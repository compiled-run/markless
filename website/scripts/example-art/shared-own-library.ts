// A library's public computers for the Shared "every user gets their own copy" figure: a desk with its computer, the reading-room door, and the people who come in.
// Run from website/: node --experimental-strip-types scripts/example-art/shared-own-library.ts
import { PINK, YELLOW, arc, dab, dot, draw, loop, shade, sheet, write } from './kit.ts';
import type { P } from '../../components/figures/ink/ink.ts';
import { ellipse, roundRect } from '../../components/figures/ink/desk.ts';
import { BLUE, GREEN, box, finish, frames, part, person } from './shared-kit.ts';

const WOOD = '#d9b48a';

// A desk 100 x 110: the monitor (screen x 14 to 86, y 6 to 58), its stand, the desk top at y 70, a keyboard and a chair.
function desk(): string {
	const s = sheet(20101);
	let marks = '';
	marks += part(s, () => {
		const top = box(2, 70, 98, 76);
		dab(s, top, WOOD);
		loop(s, top, 1.4);
		draw(s, [[8, 76], [8, 108]], 1.4);
		draw(s, [[92, 76], [92, 108]], 1.4);
		const bezel = roundRect(10, 2, 90, 62, 3);
		dab(s, bezel, '#4a4f55');
		loop(s, bezel, 1.4);
		dab(s, roundRect(14, 6, 86, 58, 2), '#f3efe6');
		draw(s, [[46, 62], [46, 68]], 2);
		draw(s, [[38, 69], [54, 69]], 1.4);
		const keys = roundRect(28, 64, 66, 69, 1);
		dab(s, keys, '#e9e3d4');
		loop(s, keys, 0.8);
		const chair: P[] = [...arc(50, 88, 16, 5, 180, 360, 8), [66, 100], [34, 100]];
		dab(s, chair, '#6e7a86');
		loop(s, chair, 1.1);
		draw(s, [[50, 100], [50, 108]], 1.2);
		draw(s, [[40, 108], [60, 108]], 1.2);
	});
	return finish(s, '0 0 100 110', [], marks);
}

// The reading-room door, 50 x 110: shut, then open with the room's light on the floor.
const door = frames(20201, 50, 110, 2, (s, x, i) => {
	const frame = box(x + 4, 4, x + 46, 108);
	return part(s, () => {
		loop(s, frame, 1.6);
		if (i) {
			dab(s, [[x + 6, 6], [x + 44, 6], [x + 44, 106], [x + 6, 106]], '#fbe7a8');
			const leaf: P[] = [[x + 6, 6], [x + 16, 12], [x + 16, 102], [x + 6, 106]];
			dab(s, leaf, WOOD);
			loop(s, leaf, 1.2);
		} else {
			const leaf = box(x + 6, 6, x + 44, 106);
			dab(s, leaf, WOOD);
			loop(s, leaf, 1.2);
			loop(s, box(x + 12, 14, x + 38, 50), 0.8);
			loop(s, box(x + 12, 58, x + 38, 98), 0.8);
			dot(s, x + 39, 60, 1.6);
		}
		shade(s, box(x + 4, 104, x + 46, 108), -0.4, 2);
	});
});

const faces: [string, Parameters<typeof person>[0]][] = [
	[PINK, { seed: 41, hair: 'long', mouth: 'smile', top: 'crew', bust: true }],
	['#9ec3e0', { seed: 42, hair: 'messy', mouth: 'grin', glasses: true, top: 'hoodie', bust: true }],
	[YELLOW, { seed: 43, hair: 'curly', mouth: 'smile', top: 'tee', bust: true }],
	[GREEN, { seed: 44, hair: 'bald', beard: 'full', mouth: 'flat', top: 'blazer', bust: true }],
	['#c9a7d8', { seed: 45, hair: 'quiff', mouth: 'smirk', top: 'crew', bust: true }],
	[BLUE, { seed: 46, hair: 'sides', grey: true, glasses: true, mouth: 'smile', top: 'blazer', bust: true, wrinkles: true }],
];
for (const [i, [wash, g]] of faces.entries()) {
	const s = sheet(20300 + i);
	const ring = ellipse(20, 20, 18.5, 18.5, 32);
	const marks = part(s, () => {
		dab(s, ring, wash);
		loop(s, ring, 1.2);
	}) + person(g, 2, 2, 36);
	write(`shared-own-visitor-${i}`, finish(s, '0 0 40 40', [], marks));
}

write('shared-own-desk', desk());
write('shared-own-door', door);
