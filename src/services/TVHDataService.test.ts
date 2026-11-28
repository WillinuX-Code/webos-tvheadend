import TVHDataService from './TVHDataService';

const settings = { tvhUrl: 'http://tvh:9981', user: '', password: '', dvrUuid: 1 };

const recordingEntry = (uuid: string, start: number) => ({
    uuid,
    start,
    stop: start + 3600,
    disp_title: 'title ' + uuid,
    disp_description: '',
    disp_subtitle: '',
    channel: 'channel-uuid',
    channelname: 'Channel',
    channel_icon: '',
    url: 'dvrfile/' + uuid
});

/** fake proxy that answers by url and fails for urls containing failPath */
const fakeProxy = (failPath: string): HttpProxyInterface => ({
    call: <T,>(params: ProxyRequestParams) => {
        if (params.url.includes(failPath)) {
            return Promise.reject({ errorText: 'Server answered with StatusCode 500', statusCode: 500 });
        }
        const entries = params.url.includes('grid_finished')
            ? [recordingEntry('finished', 2000)]
            : params.url.includes('grid_failed')
            ? [recordingEntry('failed', 1000)]
            : [recordingEntry('upcoming', 3000)];
        return Promise.resolve(({ entries, total: entries.length } as unknown) as T);
    },
    isAvailable: () => Promise.resolve(true)
});

describe('TVHDataService recordings', () => {
    beforeEach(() => {
        jest.spyOn(console, 'log').mockImplementation(() => undefined);
    });

    afterEach(() => {
        jest.restoreAllMocks();
    });

    it('returns all recordings sorted by start time', async () => {
        const service = new TVHDataService(settings, fakeProxy('none'));

        const recordings = await service.retrieveRecordings();

        expect(recordings.map((recording) => recording.getEvents()[0].getId())).toEqual([
            'failed',
            'finished',
            'upcoming'
        ]);
    });

    it('returns the remaining recordings when one request fails', async () => {
        const service = new TVHDataService(settings, fakeProxy('grid_finished'));

        const recordings = await service.retrieveRecordings();

        expect(recordings.map((recording) => recording.getEvents()[0].getId())).toEqual(['failed', 'upcoming']);
    });

    it('passes an empty list to the callback when upcoming recordings fail', async () => {
        const service = new TVHDataService(settings, fakeProxy('grid_upcoming'));
        const callback = jest.fn();

        service.retrieveUpcomingRecordings(callback);
        await new Promise((resolve) => setTimeout(resolve, 0));

        expect(callback).toHaveBeenCalledWith([]);
    });
});

const playlist = [
    '#EXTM3U',
    '#EXTINF:-1 tvg-id="uuid-a" tvg-chno="1",Channel A',
    'http://tvh:9981/stream/channelid/1',
    '#EXTINF:-1 tvg-id="uuid-b" tvg-chno="2",Channel B',
    'http://tvh:9981/stream/channelid/2'
].join('\n');

// tvheadend times are in seconds; keep them current so the epg cache does not drop them as too old
const nowSeconds = Math.floor(Date.now() / 1000);

const epgEntry = (eventId: number, channelUuid: string) => ({
    eventId,
    start: nowSeconds + eventId * 3600,
    stop: nowSeconds + eventId * 3600 + 3600,
    title: 'event ' + eventId,
    description: '',
    subtitle: '',
    channelUuid
});

/** fake proxy serving a playlist and an epg split into pages of two entries */
const epgProxy = (entries: ReturnType<typeof epgEntry>[]): HttpProxyInterface => ({
    call: <T,>(params: ProxyRequestParams) => {
        if (params.url.includes('playlist/')) {
            return Promise.resolve((playlist as unknown) as T);
        }
        const start = Number(new URL(params.url).searchParams.get('start'));
        const page = entries.slice(start, start + 2);
        return Promise.resolve(({ entries: page, totalCount: entries.length } as unknown) as T);
    },
    isAvailable: () => Promise.resolve(true)
});

/** resolve once fn returns true, checking after each macrotask */
const waitFor = async (fn: () => boolean) => {
    for (let i = 0; i < 50 && !fn(); i++) {
        await new Promise((resolve) => setTimeout(resolve, 0));
    }
    expect(fn()).toBe(true);
};

describe('TVHDataService EPG', () => {
    beforeEach(() => {
        jest.spyOn(console, 'log').mockImplementation(() => undefined);
    });

    afterEach(() => {
        jest.restoreAllMocks();
    });

    it('adds events from all pages to their channels and skips unknown channels', async () => {
        const service = new TVHDataService(
            settings,
            epgProxy([epgEntry(1, 'uuid-a'), epgEntry(2, 'uuid-b'), epgEntry(3, 'unknown'), epgEntry(4, 'uuid-a')])
        );
        const channels = await service.retrieveM3UChannels();
        const callback = jest.fn();

        service.retrieveTVHEPG(0, callback);
        await waitFor(() => callback.mock.calls.length >= 2);

        const eventIds = channels.map((channel) => channel.getEvents().map((event) => event.getId()));
        expect(eventIds).toEqual([[1, 4], [2]]);
    });
});

describe('TVHDataService recordings requests', () => {
    it('requests finished, failed and upcoming recordings in parallel', async () => {
        jest.spyOn(console, 'log').mockImplementation(() => undefined);
        const pending: Array<() => void> = [];
        const proxy: HttpProxyInterface = {
            call: <T,>() =>
                new Promise<T>((resolve) =>
                    pending.push(() => resolve(({ entries: [], total: 0 } as unknown) as T))
                ),
            isAvailable: () => Promise.resolve(true)
        };
        const service = new TVHDataService(settings, proxy);

        const result = service.retrieveRecordings();
        await Promise.resolve();

        expect(pending.length).toBe(3);
        pending.forEach((resolve) => resolve());
        await expect(result).resolves.toEqual([]);
        jest.restoreAllMocks();
    });
});
