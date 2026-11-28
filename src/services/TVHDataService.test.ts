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
