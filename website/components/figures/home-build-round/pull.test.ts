import { expect, it } from 'vitest';
import { shift, slide } from './pull.ts';

it('keeps pulls in drawing units and inside each handle’s travel', () => {
	const start = { pointer: 4, start: 100, scale: 2, distance: 0 };
	expect(shift(start, 140, 0, 50).distance).toBe(50);
	expect(shift(start, 80, 0, 50).distance).toBe(0);
	expect(shift(start, 115, 0, 50).distance).toBe(30);
});

it('slides in both directions with no travel beyond the ends', () => {
	expect(slide(0, 540, 416)).toBe(1);
	expect(slide(1, -208, 416)).toBe(0.5);
	expect(slide(0.5, -290, 416)).toBe(0);
});
