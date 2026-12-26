// Two desks in two cities for the Shared "a calculated value can be shared" meeting planner: London by morning light, Tokyo by evening, each with a wall clock.
// Run from website/: node --experimental-strip-types scripts/example-art/shared-sum-zones.ts
import { PINK, YELLOW, dab, dot, draw, loop, sheet, write } from './kit.ts';
import type { P } from '../../components/figures/ink/ink.ts';
import { ellipse, roundRect } from '../../components/figures/ink/desk.ts';
import { BLUE, box, finish, part, person } from './shared-kit.ts';

// The scene is 240 x 150, split at x 120. Each half has a window, a wall clock (centre (x0 + 92, 34), r 18), a person and a desk at y 128.
function half(s: ReturnType<typeof sheet>, x0: number, night: boolean): string {
	let marks = '';
	marks += part(s, () => {
		const pane = box(x0 + 8, 10, x0 + 60, 58);
		dab(s, pane, night ? '#3d4a6b' : '#cfe2ee');
		loop(s, pane, 1.2);
		draw(s, [[x0 + 34, 10], [x0 + 34, 58]], 0.8);
		if (night) {
			// Tokyo's skyline under the evening sky.
			for (const [x, h] of [[12, 22], [20, 34], [30, 16], [40, 28], [50, 20]] as P[]) {
				const tower = box(x0 + x, 58 - h, x0 + x + 7, 58);
				dab(s, tower, '#2b3350');
				loop(s, tower, 0.6);
				dot(s, x0 + x + 3.5, 58 - h + 4, 0.6);
			}
		} else {
			// The morning sun and a red bus going past.
			const sun = ellipse(x0 + 20, 22, 5, 5, 12);
			dab(s, sun, YELLOW);
			loop(s, sun, 0.7);
			const bus = roundRect(x0 + 36, 44, x0 + 58, 56, 2);
			dab(s, bus, '#e07a6a');
			loop(s, bus, 0.8);
			for (const x of [40, 46, 52]) loop(s, box(x0 + x, 46, x0 + x + 4, 50), 0.4);
		}
		const face = ellipse(x0 + 92, 34, 18, 18, 30);
		dab(s, face, '#f3efe6');
		loop(s, face, 1.4);
		for (let h = 0; h < 12; h++) {
			const a = (h / 12) * Math.PI * 2;
			draw(s, [[x0 + 92 + Math.sin(a) * 14, 34 - Math.cos(a) * 14], [x0 + 92 + Math.sin(a) * 16.5, 34 - Math.cos(a) * 16.5]], h % 3 ? 0.5 : 1);
		}
		const top = box(x0 + 2, 128, x0 + 118, 134);
		dab(s, top, '#d9b48a');
		loop(s, top, 1.3);
		draw(s, [[x0 + 8, 134], [x0 + 8, 150]], 1.2);
		draw(s, [[x0 + 112, 134], [x0 + 112, 150]], 1.2);
		const laptop: P[] = [[x0 + 66, 128], [x0 + 70, 104], [x0 + 104, 104], [x0 + 108, 128]];
		dab(s, laptop, '#9a9ea3');
		loop(s, laptop, 1.1);
	});
	marks += person(night
		? { seed: 61, hair: 'flat', mouth: 'smile', top: 'crew', bust: true, accent: [BLUE, 'chest'] }
		: { seed: 62, hair: 'curly', mouth: 'grin', top: 'blazer', bust: true, accent: [PINK, 'chest'] }, x0 + 16, 80, 50, false);
	return marks;
}

function scene(): string {
	const s = sheet(22101);
	const marks = half(s, 0, false) + half(s, 120, true);
	draw(s, [[120, 0], [120, 150]], 1.4);
	return finish(s, '0 0 240 150', [], marks);
}

// A clock hand from the centre of a 40 x 40 box, pointing up; CSS turns it.
function hand(long: boolean): string {
	const s = sheet(long ? 22201 : 22202);
	// Dark in both themes: the hands sit on the clock's pale face.
	const marks = part(s, () => {
		draw(s, [[20, 21], [20, long ? 6 : 10]], long ? 1 : 1.6);
		dot(s, 20, 20, 1.6);
	});
	return finish(s, '0 0 40 40', [], marks);
}

write('shared-sum-offices', scene());
write('shared-sum-hour-hand', hand(false));
write('shared-sum-minute-hand', hand(true));

