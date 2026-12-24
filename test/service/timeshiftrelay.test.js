const test = require('node:test');
const assert = require('node:assert');
const http = require('http');
const relay = require('../../service/timeshiftrelay');

const UUID = 'abc123';

/** tvheadend's /dvrfile behaviour: ranges within the current size only, otherwise 200 with an error page */
function fakeTvh() {
    const state = { data: Buffer.alloc(0), exists: true, ranges: [], cutAfter: 0 };
    const server = http.createServer((req, res) => {
        if (!state.exists) return res.writeHead(404).end('<HTML>404</HTML>');
        const [, from, to] = /^bytes=(\d+)-(\d*)$/.exec(req.headers.range);
        state.ranges.push(req.headers.range);
        const size = state.data.length;
        const start = Number(from);
        const end = to === '' ? size - 1 : Number(to);
        if (start >= size || end >= size) return res.writeHead(200).end('<HTML>200 OK</HTML>');
        res.writeHead(206, {
            'Content-Type': 'video/mp2t',
            'Content-Range': `bytes ${start}-${end}/${size}`,
            'Content-Length': end - start + 1
        });
        const body = state.data.subarray(start, end + 1);
        if (state.cutAfter && body.length > state.cutAfter) {
            res.write(body.subarray(0, state.cutAfter), () => setTimeout(() => res.destroy(), 20));
            state.cutAfter = 0;
            return;
        }
        res.end(body);
    });
    return new Promise((resolve) =>
        server.listen(0, '127.0.0.1', () => {
            state.server = server;
            state.url = `http://127.0.0.1:${server.address().port}/dvrfile/${UUID}`;
            state.append = (n) => {
                const part = Buffer.alloc(n);
                for (let i = 0; i < n; i++) part[i] = (state.data.length + i) % 251;
                state.data = Buffer.concat([state.data, part]);
            };
            resolve(state);
        })
    );
}

const call = (payload) => new Promise((resolve) => relay.handleTimeshift({ payload, respond: resolve }));
const get = (url) => new Promise((resolve, reject) => http.get(url, { agent: false }, resolve).on('error', reject));
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const readAll = async (res) => {
    const chunks = [];
    for await (const chunk of res) chunks.push(chunk);
    return Buffer.concat(chunks);
};

test.describe('timeshift relay', () => {
    let tvh;
    test.beforeEach(async () => {
        relay.settings.pollInterval = 20;
        relay.settings.endTimeout = 400;
        relay.settings.chunkSize = 100000;
        tvh = await fakeTvh();
    });
    test.afterEach(async () => {
        await call({ action: 'stop' });
        tvh.server.closeAllConnections();
        tvh.server.close();
    });

    test('streams a growing recording as one body and ends when it stops growing', async () => {
        tvh.append(250000);
        const { result } = await call({ action: 'start', url: tvh.url });
        const res = await get(result);
        assert.strictEqual(res.statusCode, 200);
        assert.strictEqual(res.headers['content-type'], 'video/mp2t');
        assert.strictEqual(res.headers['transfer-encoding'], undefined);
        const body = readAll(res);
        for (let i = 0; i < 5; i++) {
            await sleep(100);
            tvh.append(30000);
        }
        assert.ok((await body).equals(tvh.data));
        assert.strictEqual(tvh.ranges[1], 'bytes=250000-');
    });

    test('waits for a recording file that does not exist yet', async () => {
        tvh.exists = false;
        const { result } = await call({ action: 'start', url: tvh.url });
        const response = get(result);
        await sleep(100);
        tvh.append(5000);
        tvh.exists = true;
        assert.ok((await readAll(await response)).equals(tvh.data));
    });

    test('answers 404 if no recording ever shows up', async () => {
        tvh.exists = false;
        const { result } = await call({ action: 'start', url: tvh.url });
        assert.strictEqual((await get(result)).statusCode, 404);
    });

    test('continues where tvheadend cut the connection', async () => {
        tvh.append(90000);
        tvh.cutAfter = 40000;
        const { result } = await call({ action: 'start', url: tvh.url });
        assert.ok((await readAll(await get(result))).equals(tvh.data));
    });

    test('a paused player loses nothing and is not dropped', async () => {
        relay.settings.chunkSize = 4 * 1024 * 1024;
        tvh.append(30 * 1024 * 1024);
        const { result } = await call({ action: 'start', url: tvh.url });
        const res = await get(result);
        res.pause();
        await sleep(1000); // longer than endTimeout
        const requests = tvh.ranges.length;
        assert.ok(requests < 8, 'reads ahead of a paused player: ' + requests);
        tvh.append(1000);
        const body = await readAll(res);
        assert.strictEqual(body.length, tvh.data.length);
        assert.ok(body.equals(tvh.data));
    });

    test('stop drops the player and the url', async () => {
        tvh.append(1000);
        const { result } = await call({ action: 'start', url: tvh.url });
        const res = await get(result);
        res.on('error', () => undefined);
        res.resume();
        const closed = new Promise((resolve) => res.on('close', resolve));
        await call({ action: 'stop' });
        await closed;
        await assert.rejects(get(result));
        const count = tvh.ranges.length;
        await sleep(100);
        assert.strictEqual(tvh.ranges.length, count);
    });

    test('only relays recordings and only the current one', async () => {
        assert.strictEqual((await call({ action: 'start', url: 'http://example.com/x' })).returnValue, false);
        assert.strictEqual((await call({ action: 'other' })).returnValue, false);
        const first = await call({ action: 'start', url: tvh.url });
        const second = await call({ action: 'start', url: tvh.url });
        assert.notStrictEqual(first.result, second.result);
        const wrong = second.result.replace(/[^/]+$/, 'nope');
        assert.strictEqual((await get(wrong)).statusCode, 404);
    });
});
