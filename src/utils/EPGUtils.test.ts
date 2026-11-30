import EPGUtils from './EPGUtils';

const event = (start: number, end: number) => ({
    getStart: jest.fn(() => start),
    getEnd: jest.fn(() => end)
});

describe('EPGUtils.getEventsInTimeRange', () => {
    it('returns events starting, ending or running through the range', () => {
        const before = event(0, 50);
        const endingInside = event(50, 120);
        const inside = event(120, 180);
        const startingInside = event(180, 250);
        const spanning = event(90, 300);

        expect(EPGUtils.getEventsInTimeRange([before, endingInside, inside, startingInside], 100, 200)).toEqual([
            endingInside,
            inside,
            startingInside
        ]);
        expect(EPGUtils.getEventsInTimeRange([spanning], 100, 200)).toEqual([spanning]);
    });

    it('stops checking events after the first event past the range', () => {
        const inside = event(100, 200);
        const after = event(300, 400);
        const later = event(400, 500);

        expect(EPGUtils.getEventsInTimeRange([inside, after, later], 100, 200)).toEqual([inside]);
        expect(later.getStart).not.toHaveBeenCalled();
    });

    it('returns an empty list when no event is in range', () => {
        expect(EPGUtils.getEventsInTimeRange([event(0, 50), event(300, 400)], 100, 200)).toEqual([]);
    });
});

describe('EPGUtils.toTimeString', () => {
    it('formats with the locale, also when the formatter is reused', () => {
        const time = new Date(2020, 11, 8, 20, 15).getTime();
        expect(EPGUtils.toTimeString(time, 'de-DE')).toBe('20:15');
        expect(EPGUtils.toTimeString(time + 60 * 1000, 'de-DE')).toBe('20:16');
    });
});
