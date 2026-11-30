import Rect from './Rect';

// Rect takes top, left, bottom, right
describe('Rect.intersects', () => {
    const rect = new Rect(0, 0, 100, 100);

    it('is true for overlapping rects', () => {
        expect(rect.intersects(new Rect(50, 50, 150, 150))).toBe(true);
        expect(rect.intersects(new Rect(10, 10, 20, 20))).toBe(true);
    });

    it('is false for rects that only touch or are apart', () => {
        expect(rect.intersects(new Rect(100, 0, 200, 100))).toBe(false);
        expect(rect.intersects(new Rect(0, 150, 100, 200))).toBe(false);
    });
});
