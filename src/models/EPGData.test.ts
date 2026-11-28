import EPGData from './EPGData';
import EPGChannel from './EPGChannel';
import EPGEvent from './EPGEvent';

const event = (id: number, start: number, end: number) => new EPGEvent(id, start, end, 'title', '', '', 'uuid');

const dataWithEvents = (events: EPGEvent[]) => {
    const channel = new EPGChannel(undefined, 'channel', 1, 'uuid', new URL('http://tvh/stream/1'));
    channel.setEvents(events);
    const data = new EPGData();
    data.updateChannels([channel]);
    return data;
};

describe('EPGData', () => {
    const events = [event(1, 100, 200), event(2, 200, 300), event(3, 300, 400)];

    describe('getEventBeforeTimestamp', () => {
        it('returns the latest event that ended before the timestamp', () => {
            expect(dataWithEvents(events).getEventBeforeTimestamp(0, 310)?.getId()).toBe(2);
        });

        it('returns undefined when no event ended before the timestamp', () => {
            expect(dataWithEvents(events).getEventBeforeTimestamp(0, 150)).toBeUndefined();
        });

        it('returns undefined for a channel without events', () => {
            expect(dataWithEvents([]).getEventBeforeTimestamp(0, 150)).toBeUndefined();
        });
    });

    describe('getEventAfterTimestamp', () => {
        it('returns the earliest event that starts after the timestamp', () => {
            expect(dataWithEvents(events).getEventAfterTimestamp(0, 150)?.getId()).toBe(2);
        });

        it('returns undefined when no event starts after the timestamp', () => {
            expect(dataWithEvents(events).getEventAfterTimestamp(0, 350)).toBeUndefined();
        });

        it('returns undefined for a channel without events', () => {
            expect(dataWithEvents([]).getEventAfterTimestamp(0, 150)).toBeUndefined();
        });
    });

    describe('getEventAtTimestamp', () => {
        it('returns the event running at the timestamp', () => {
            expect(dataWithEvents(events).getEventAtTimestamp(0, 250)?.getId()).toBe(2);
        });
    });
});
