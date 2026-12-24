import TimeshiftSession, { TimeshiftApi, TimeshiftEnd, TimeshiftRecording } from './TimeshiftSession';

const flush = async () => {
    for (let i = 0; i < 20; i++) await Promise.resolve();
};

const advance = async (millis: number) => {
    for (let passed = 0; passed < millis; passed += 1000) {
        jest.advanceTimersByTime(1000);
        await flush();
    }
};

class FakeApi implements TimeshiftApi {
    recordings: TimeshiftRecording[] = [];
    deleted: string[] = [];
    stop = 0;
    failCreate = false;
    failDelete = 0;
    filename = '/recordings/x.ts';

    async createTimeshift(channelUuid: string, stop: number) {
        if (this.failCreate) throw { statusCode: 500 };
        this.stop = stop;
        this.recordings.push({ uuid: 'rec', filename: this.filename, isRecording: true });
        return 'rec';
    }
    async extendTimeshift(uuid: string, stop: number) {
        this.stop = stop;
    }
    async retrieveTimeshifts() {
        return this.recordings;
    }
    async deleteTimeshift(uuid: string) {
        if (this.failDelete-- > 0) throw { statusCode: 500 };
        this.recordings = this.recordings.filter((recording) => recording.uuid !== uuid);
        this.deleted.push(uuid);
    }
    getTimeshiftUrl(uuid: string) {
        return 'http://tvh/dvrfile/' + uuid;
    }
}

describe('TimeshiftSession', () => {
    let api: FakeApi;
    let ends: TimeshiftEnd[];
    const relay = { start: jest.fn(), stop: jest.fn() };
    const create = (limit = 60) => new TimeshiftSession(api, relay, 'channel', limit, (reason) => ends.push(reason));

    beforeEach(() => {
        jest.useFakeTimers('modern');
        jest.spyOn(console, 'log').mockImplementation(() => undefined);
        relay.start.mockReset().mockResolvedValue('http://127.0.0.1:1/x');
        relay.stop.mockReset().mockResolvedValue('');
        api = new FakeApi();
        ends = [];
    });

    afterEach(() => {
        jest.useRealTimers();
        jest.restoreAllMocks();
    });

    it('plays the recording through the relay and deletes it at the end', async () => {
        const session = create();
        expect(await session.getSource()).toEqual({ url: 'http://127.0.0.1:1/x', isMpegTs: true });
        expect(relay.start).toHaveBeenCalledWith('http://tvh/dvrfile/rec');
        session.end();
        await flush();
        expect(api.deleted).toEqual(['rec']);
        expect(relay.stop).toHaveBeenCalledTimes(1);
        expect(ends).toEqual([]);
    });

    it('knows other containers than transport stream', async () => {
        api.filename = '/recordings/x.mkv';
        expect((await create().getSource()).isMpegTs).toBe(false);
    });

    it('gives up and deletes the recording if it is paused for too long', async () => {
        create(60);
        await flush();
        await advance(59 * 60 * 1000);
        expect(ends).toEqual([]);
        await advance(60 * 1000);
        expect(ends).toEqual(['limit']);
        expect(api.deleted).toEqual(['rec']);
    });

    it('does not give up while the recording is watched, and starts over with the next pause', async () => {
        const session = create(60);
        await advance(50 * 60 * 1000);
        session.resume();
        await advance(65 * 60 * 1000);
        expect(ends).toEqual([]);
        session.pause();
        await advance(59 * 60 * 1000);
        expect(ends).toEqual([]);
        await advance(60 * 1000);
        expect(ends).toEqual(['limit']);
    });

    it('keeps the recording only a few minutes ahead and at most four hours', async () => {
        const start = Date.now() / 1000;
        const session = create();
        await flush();
        expect(api.stop - start).toBeCloseTo(300, -1);
        session.resume();
        await advance(10 * 60 * 1000);
        expect(api.stop - start).toBeCloseTo(900, -1);
        await advance(4 * 60 * 60 * 1000);
        expect(api.stop - start).toBeCloseTo(4 * 60 * 60, -1);
        session.end();
        const last = api.stop;
        await advance(5 * 60 * 1000);
        expect(api.stop).toBe(last);
    });

    it('deletes the recording if the channel is changed while it is created', async () => {
        const session = create();
        session.end();
        await expect(session.getSource()).rejects.toThrow('ended');
        await flush();
        expect(api.deleted).toEqual(['rec']);
        expect(ends).toEqual([]);
    });

    it('reports a failure to record and leaves nothing behind', async () => {
        api.failCreate = true;
        create();
        await flush();
        expect(ends).toEqual(['failed']);
    });

    it('fails if the recording never starts, e.g. without a free tuner', async () => {
        api.filename = '';
        create();
        await flush();
        await advance(20 * 1000);
        expect(ends).toEqual(['failed']);
        expect(api.deleted).toEqual(['rec']);
    });

    it('tries again if deleting fails', async () => {
        api.failDelete = 2;
        const session = create();
        await session.getSource();
        session.end();
        await advance(6000);
        expect(api.deleted).toEqual(['rec']);
    });

    it('cleans up recordings of an earlier run', async () => {
        api.recordings = [
            { uuid: 'a', filename: '', isRecording: true },
            { uuid: 'b', filename: '', isRecording: false }
        ];
        await TimeshiftSession.cleanUp(api);
        expect(api.deleted).toEqual(['a', 'b']);
    });
});
