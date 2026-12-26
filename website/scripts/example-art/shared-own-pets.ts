// Two rooms and a laptop for the Shared "every user gets their own copy" pets figure: Ana's room by day, Ben's by night, each with a laptop open on the same pet site, and the pet itself.
// Run from website/: node --experimental-strip-types scripts/example-art/shared-own-pets.ts
import { PINK, YELLOW, arc, dab, dot, draw, loop, shade, sheet, write } from './kit.ts';
import type { P } from '../../components/figures/ink/ink.ts';
import { ellipse, roundRect } from '../../components/figures/ink/desk.ts';
import { GREEN, box, finish, part } from './shared-kit.ts';

const WOOD = '#d9b48a';

// A room 160 x 170: a window (day or night), a shelf, the desk top at y 150, and the laptop's lid (screen x 40 to 152, y 52 to 132) and base.
function room(seed: number, night: boolean): string {
	const s = sheet(seed);
	let marks = '';
	marks += part(s, () => {
		const pane = box(100, 8, 152, 44);
		dab(s, pane, night ? '#3d4a6b' : '#cfe2ee');
		loop(s, pane, 1.2);
		draw(s, [[126, 8], [126, 44]], 0.8);
		draw(s, [[100, 26], [152, 26]], 0.8);
		if (night) {
			const moon = ellipse(140, 16, 4, 4, 12);
			dab(s, moon, '#f6e7a6');
			loop(s, moon, 0.7);
			for (const [x, y] of [[108, 14], [116, 36], [134, 38]] as P[]) dot(s, x, y, 0.6);
		} else {
			const sun = ellipse(112, 16, 4.5, 4.5, 12);
			dab(s, sun, YELLOW);
			loop(s, sun, 0.7);
		}
		// A plant by day, a lamp by night.
		if (night) {
			const shade1: P[] = [[10, 50], [26, 50], [30, 66], [6, 66]];
			dab(s, shade1, YELLOW);
			loop(s, shade1, 1);
			draw(s, [[18, 66], [18, 146]], 1.2);
			draw(s, [[10, 148], [26, 148]], 1.4);
		} else {
			const potA: P[] = [[8, 130], [24, 130], [22, 148], [10, 148]];
			dab(s, potA, '#d98a5f');
			loop(s, potA, 1);
			for (const [x, y] of [[10, 112], [16, 104], [22, 114]] as P[]) {
				const leaf = ellipse(x, y, 4, 9, 12);
				dab(s, leaf, GREEN);
				loop(s, leaf, 0.8);
			}
		}
		const top = box(0, 148, 160, 156);
		dab(s, top, WOOD);
		loop(s, top, 1.4);
		const lid = roundRect(36, 48, 156, 136, 4);
		dab(s, lid, '#4a4f55');
		loop(s, lid, 1.5);
		dab(s, roundRect(40, 52, 152, 132, 2), '#f3efe6');
		const base: P[] = [[32, 137], [158, 137], [160, 148], [28, 148]];
		dab(s, base, '#9a9ea3');
		loop(s, base, 1.3);
		draw(s, [[80, 143], [112, 143]], 1);
	});
	return finish(s, '0 0 160 170', [], marks);
}

// The pet: a round, soft creature with ears, sitting on a cushion, 60 x 56.
function pet(): string {
	const s = sheet(21301);
	const marks = part(s, () => {
		const cushion = ellipse(30, 48, 24, 6, 20);
		dab(s, cushion, PINK);
		loop(s, cushion, 1);
		const body = ellipse(30, 30, 17, 16, 28);
		dab(s, body, '#f2c75c');
		loop(s, body, 1.4);
		for (const side of [-1, 1]) {
			const ear: P[] = [[30 + side * 8, 17], [30 + side * 15, 4], [30 + side * 16, 20]];
			dab(s, ear, '#f2c75c');
			loop(s, ear, 1.1);
			dot(s, 30 + side * 6, 28, 1.6);
			dab(s, ellipse(30 + side * 10, 34, 3, 2, 10), PINK);
		}
		draw(s, arc(30, 34, 3, 2, 20, 160, 6), 0.9);
		shade(s, arc(30, 30, 17, 16, 20, 120, 10).concat([[34, 40], [40, 36]]), -0.9, 2.4);
	});
	return finish(s, '0 0 60 56', [], marks);
}

write('shared-own-room-day', room(21101, false));
write('shared-own-room-night', room(21201, true));
write('shared-own-pet', pet());

