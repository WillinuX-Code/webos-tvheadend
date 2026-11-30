const HALF_HOUR_MILLIS = 30 * 60 * 1000;

/**
 * Layout helpers for the magazine style EPG (channels as columns, time running downwards)
 */
export default class MagazineLayout {
    /**
     * first visible channel column, so that the focused channel is visible
     * and the columns only scroll when the focus leaves the visible range
     */
    static getFirstVisibleColumn(
        firstVisible: number,
        focused: number,
        visibleCount: number,
        channelCount: number
    ): number {
        let first = firstVisible;
        if (focused < first) {
            first = focused;
        } else if (focused >= first + visibleCount) {
            first = focused - visibleCount + 1;
        }
        return Math.max(0, Math.min(first, channelCount - visibleCount));
    }

    /**
     * start time of the visible time range, so that the start of the focused event
     * and as much of it as possible is visible. When the view has to move, the event
     * starts half an hour below the top and the view start is aligned to half hours.
     */
    static getViewStart(viewStart: number, eventStart: number, eventEnd: number, viewportMillis: number): number {
        const viewEnd = viewStart + viewportMillis;
        const visibleEventEnd = Math.min(eventEnd, eventStart + viewportMillis / 2);
        if (eventStart >= viewStart && visibleEventEnd <= viewEnd) {
            return viewStart;
        }
        return MagazineLayout.getAlignedViewStart(eventStart);
    }

    /**
     * view start that shows the time half an hour or less below the top, aligned to half hours
     */
    static getAlignedViewStart(time: number): number {
        return Math.floor((time - HALF_HOUR_MILLIS) / HALF_HOUR_MILLIS) * HALF_HOUR_MILLIS;
    }

    /**
     * label times (aligned to the given spacing) within the time range
     */
    static getTimeLabels(from: number, to: number, spacingMillis: number): number[] {
        const labels: number[] = [];
        for (let time = Math.ceil(from / spacingMillis) * spacingMillis; time < to; time += spacingMillis) {
            labels.push(time);
        }
        return labels;
    }
}
