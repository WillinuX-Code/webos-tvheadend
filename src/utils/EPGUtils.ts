/**
 * Created by satadru on 3/31/17.
 */
export default class EPGUtils {
    private static timeFormats = new Map<string, Intl.DateTimeFormat>();

    static getWeekdayName(dateMillis: number, locale: string) {
        const date = new Date(dateMillis);
        return date.toLocaleString(locale, { weekday: 'short' });
    }

    static scaleBetween(unscaledNum: number, max: number, min = 0, minAllowed = 0, maxAllowed = 3840) {
        return ((maxAllowed - minAllowed) * (unscaledNum - min)) / (max - min) + minAllowed;
    }

    /**
     * round date to given number of minutes
     *
     * @param {Number} minutes
     * @param {Date} d
     */
    static getRoundedDate(minutes: number, d = new Date()) {
        const ms = 1000 * 60 * minutes; // convert minutes to ms
        const roundedDate = new Date(Math.round(d.getTime() / ms) * ms);
        return roundedDate;
    }
    /**
     * format time with locale formatting
     *
     * @param {Number} time
     */
    static toTimeString(time: number, locale: string) {
        // creating a formatter is expensive on the TV and the EPG formats a time for every event it draws
        let format = EPGUtils.timeFormats.get(locale);
        if (!format) {
            format = new Intl.DateTimeFormat(locale, { hour: '2-digit', minute: '2-digit' });
            EPGUtils.timeFormats.set(locale, format);
        }
        return format.format(new Date(time));
    }

    /**
     * format date with locale formatting
     *
     * @param {Number} time
     */
    static toDateString(time: number, locale: string) {
        const options = {
            day: '2-digit',
            month: '2-digit',
            year: 'numeric'
        } as const;
        return new Intl.DateTimeFormat(locale, options).format(new Date(time));
    }

    /**
     * format start - stop with locale formatting
     *
     * @param {Number} start
     * @param {Number} stop
     */
    static toTimeFrameString(start: number, stop: number, locale: string) {
        return this.toTimeString(start, locale) + ' - ' + this.toTimeString(stop, locale);
    }

    static toDuration(start: number, end: number) {
        const date = new Date(end - start);
        let result = '';
        if (date.getUTCHours() > 0) {
            result += date.getUTCHours();
            result += ':';
        }
        result += date.getMinutes() < 10 ? '0' + date.getMinutes() : date.getMinutes();
        result += ':';
        result += date.getSeconds() < 10 ? '0' + date.getSeconds() : date.getSeconds();
        return result;
    }

    /**
     * return current date in millis (or nanos?)
     */
    static getNow() {
        //return 1607462851000; // + 80000000;
        return Date.now();
    }

    /**
     * true if the event starts, ends or runs within the time range
     */
    static isInTimeRange(start: number, end: number, from: number, to: number) {
        return (start >= from && start <= to) || (end >= from && end <= to) || (start <= from && end >= to);
    }

    /**
     * events within the time range, expects events sorted by start time
     * and stops at the first event after the range
     */
    static getEventsInTimeRange<T extends { getStart(): number; getEnd(): number }>(
        events: T[],
        from: number,
        to: number
    ): T[] {
        const result: T[] = [];
        for (let i = 0; i < events.length; i++) {
            const event = events[i];
            if (EPGUtils.isInTimeRange(event.getStart(), event.getEnd(), from, to)) {
                result.push(event);
            } else if (result.length > 0) {
                break;
            }
        }
        return result;
    }
}
