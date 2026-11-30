import MagazineLayout from './MagazineLayout';

const MINUTE = 60 * 1000;
const HOUR = 60 * MINUTE;

describe('MagazineLayout.getFirstVisibleColumn', () => {
    it('keeps the columns while the focus stays visible', () => {
        expect(MagazineLayout.getFirstVisibleColumn(2, 4, 5, 20)).toBe(2);
    });

    it('scrolls right when the focus moves past the last visible column', () => {
        expect(MagazineLayout.getFirstVisibleColumn(2, 7, 5, 20)).toBe(3);
    });

    it('scrolls left when the focus moves before the first visible column', () => {
        expect(MagazineLayout.getFirstVisibleColumn(2, 1, 5, 20)).toBe(1);
    });

    it('jumps to the edges when the focus wraps around', () => {
        expect(MagazineLayout.getFirstVisibleColumn(15, 0, 5, 20)).toBe(0);
        expect(MagazineLayout.getFirstVisibleColumn(0, 19, 5, 20)).toBe(15);
    });

    it('starts at the first column when there are fewer channels than columns', () => {
        expect(MagazineLayout.getFirstVisibleColumn(0, 2, 5, 3)).toBe(0);
    });
});

describe('MagazineLayout.getViewStart', () => {
    const viewStart = 20 * HOUR;

    it('keeps the view when the event is visible', () => {
        expect(MagazineLayout.getViewStart(viewStart, 21 * HOUR, 22 * HOUR, 3 * HOUR)).toBe(viewStart);
    });

    it('keeps the view when a long event starts visible and fills half the viewport', () => {
        expect(MagazineLayout.getViewStart(viewStart, 21 * HOUR, 26 * HOUR, 3 * HOUR)).toBe(viewStart);
    });

    it('moves the view half an hour before an event below the view', () => {
        expect(MagazineLayout.getViewStart(viewStart, 23 * HOUR + 10 * MINUTE, 24 * HOUR, 3 * HOUR)).toBe(
            22 * HOUR + 30 * MINUTE
        );
    });

    it('moves the view to an event above the view', () => {
        expect(MagazineLayout.getViewStart(viewStart, 19 * HOUR + 45 * MINUTE, 20 * HOUR, 3 * HOUR)).toBe(19 * HOUR);
    });
});

describe('MagazineLayout.getTimeLabels', () => {
    it('returns the aligned times within the range', () => {
        expect(MagazineLayout.getTimeLabels(20 * HOUR + 10 * MINUTE, 21 * HOUR + 30 * MINUTE, 30 * MINUTE)).toEqual([
            20 * HOUR + 30 * MINUTE,
            21 * HOUR
        ]);
    });
});

describe('MagazineLayout.getAlignedViewStart', () => {
    it('starts at the half hour at least half an hour before the time', () => {
        expect(MagazineLayout.getAlignedViewStart(20 * HOUR + 40 * MINUTE)).toBe(20 * HOUR);
        expect(MagazineLayout.getAlignedViewStart(20 * HOUR + 30 * MINUTE)).toBe(20 * HOUR);
    });
});
