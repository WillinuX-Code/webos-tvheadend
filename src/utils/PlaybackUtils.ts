/**
 * time calculations for recording playback, all values in seconds
 */
export default class PlaybackUtils {
    /**
     * format seconds as m:ss or h:mm:ss
     */
    static formatTime(seconds: number) {
        const total = isFinite(seconds) && seconds > 0 ? Math.floor(seconds) : 0;
        const hours = Math.floor(total / 3600);
        const minutes = Math.floor((total % 3600) / 60);
        const secs = total % 60;
        const pad = (value: number) => (value < 10 ? '0' : '') + value;
        return hours > 0 ? hours + ':' + pad(minutes) + ':' + pad(secs) : minutes + ':' + pad(secs);
    }

    /**
     * duration from the video element, or from the recording times (millis)
     * if the player does not know it (e.g. while the stream is still loading)
     */
    static getDuration(videoDuration: number, eventStart: number, eventEnd: number) {
        if (isFinite(videoDuration) && videoDuration > 0) {
            return videoDuration;
        }
        return eventEnd > eventStart ? (eventEnd - eventStart) / 1000 : 0;
    }

    /**
     * new position after skipping, kept within the recording
     * (a duration of 0 means unknown, so forward skips are not limited)
     */
    static getSeekTarget(currentTime: number, delta: number, duration: number) {
        const target = Math.max(0, currentTime + delta);
        return duration > 0 ? Math.min(target, duration) : target;
    }
}
