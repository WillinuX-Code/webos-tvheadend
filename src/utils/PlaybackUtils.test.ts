import PlaybackUtils from './PlaybackUtils';

describe('PlaybackUtils', () => {
    describe('formatTime', () => {
        it('formats minutes and seconds below one hour', () => {
            expect(PlaybackUtils.formatTime(0)).toBe('0:00');
            expect(PlaybackUtils.formatTime(65.7)).toBe('1:05');
        });

        it('adds hours from one hour on', () => {
            expect(PlaybackUtils.formatTime(3600)).toBe('1:00:00');
            expect(PlaybackUtils.formatTime(5025)).toBe('1:23:45');
        });

        it('shows 0:00 for unknown or negative times', () => {
            expect(PlaybackUtils.formatTime(NaN)).toBe('0:00');
            expect(PlaybackUtils.formatTime(Infinity)).toBe('0:00');
            expect(PlaybackUtils.formatTime(-5)).toBe('0:00');
        });
    });

    describe('getDuration', () => {
        it('uses the video duration when the player knows it', () => {
            expect(PlaybackUtils.getDuration(1800, 0, 3600 * 1000)).toBe(1800);
        });

        it('falls back to the recording start and end for live-like streams', () => {
            expect(PlaybackUtils.getDuration(Infinity, 1000, 3601000)).toBe(3600);
            expect(PlaybackUtils.getDuration(NaN, 1000, 3601000)).toBe(3600);
        });

        it('returns 0 when neither is known', () => {
            expect(PlaybackUtils.getDuration(NaN, 0, 0)).toBe(0);
        });
    });

    describe('getSeekTarget', () => {
        it('moves by the given seconds', () => {
            expect(PlaybackUtils.getSeekTarget(100, 30, 600)).toBe(130);
            expect(PlaybackUtils.getSeekTarget(100, -10, 600)).toBe(90);
        });

        it('stays within the recording', () => {
            expect(PlaybackUtils.getSeekTarget(5, -10, 600)).toBe(0);
            expect(PlaybackUtils.getSeekTarget(590, 30, 600)).toBe(600);
        });

        it('does not limit forward seeking when the duration is unknown', () => {
            expect(PlaybackUtils.getSeekTarget(590, 30, 0)).toBe(620);
        });
    });
});
