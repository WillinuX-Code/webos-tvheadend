const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { handleFileIO } = require('../../service/filehandler');

/** call handleFileIO with a fake luna message and resolve with the response */
function callFileIO(payload) {
    return new Promise((resolve) => handleFileIO({ payload, respond: resolve }));
}

test.describe('fileIO', () => {
    let previousCwd;
    let tmpDir;

    test.beforeEach(() => {
        previousCwd = process.cwd();
        tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'tvh-fileio-'));
        // the service resolves the cache file relative to its working directory
        fs.mkdirSync(path.join(tmpDir, 'cwd'));
        process.chdir(path.join(tmpDir, 'cwd'));
    });

    test.afterEach(() => {
        process.chdir(previousCwd);
        fs.rmSync(tmpDir, { recursive: true, force: true });
    });

    test('writes and reads back the epg cache', async () => {
        const data = { channel: [{ id: 1, title: 'News' }] };

        assert.deepStrictEqual(await callFileIO({ filename: 'epgcache.json', write: true, data }), {
            returnValue: true
        });
        assert.deepStrictEqual(await callFileIO({ filename: 'epgcache.json', read: true }), {
            returnValue: true,
            result: data
        });
    });

    test('responds with an error for a corrupt cache file', async () => {
        fs.writeFileSync('epgcache.json', '{"channel": [{"id": 1, "ti');

        const response = await callFileIO({ filename: 'epgcache.json', read: true });

        assert.strictEqual(response.returnValue, false);
        assert.match(response.errorText, /failed to parse file/);
    });

    test('ignores the filename sent by the caller', async () => {
        await callFileIO({ filename: '../outside.json', write: true, data: { a: 1 } });

        assert.strictEqual(fs.existsSync(path.join(tmpDir, 'outside.json')), false);
        assert.deepStrictEqual(JSON.parse(fs.readFileSync('epgcache.json', 'utf8')), { a: 1 });
    });
});
