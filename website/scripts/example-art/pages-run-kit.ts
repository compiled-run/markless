// Shared ink pieces for the Pages page's four figure rounds (files2, many, missing2, markdown2): windows, a phone, file and folder icons.
import { YELLOW, PINK, arc, dab, dot, draw, loop, sheet } from './kit.ts';
import type { Sheet } from './kit.ts';
import type { P } from '../../components/figures/ink/ink.ts';
import { ellipse, roundRect } from '../../components/figures/ink/desk.ts';
import { BLUE, GREEN, RED, box, finish } from './computed-chain-kit.ts';
import { browser, part } from './storage-key2-browser.ts';

export { BLUE, GREEN, RED, YELLOW, PINK, arc, box, browser, dab, dot, draw, ellipse, finish, loop, part, roundRect, sheet };
export type { P, Sheet };

/** A plain window `w` x `h` with a title strip `bar` tall, inked in two runs, and its paper. */
export function windowFrame(seed: number, w: number, h: number, bar = 14, extra: (s: Sheet) => string = () => ''): string {
	const s = sheet(seed);
	const outer = roundRect(2.5, 2.5, w - 2.5, h - 2.5, 5);
	loop(s, outer, 1.7);
	if (bar) draw(s, [[3, bar], [w - 3, bar]], 1.1);
	const marks = extra(s);
	return finish(s, `0 0 ${w} ${h}`, [outer], marks);
}

/** A phone front-on, 100 x 190: the body, the screen from y 18 to 172, a speaker slot and a camera dot. */
export function phone(seed: number, extra: (s: Sheet) => string = () => ''): string {
	const s = sheet(seed);
	const body = roundRect(3, 3, 97, 187, 13);
	loop(s, body, 2);
	loop(s, roundRect(8, 18, 92, 172, 3), 1);
	loop(s, roundRect(40, 9, 60, 12, 1.5), 0.7);
	dot(s, 66, 10.5, 1.3);
	loop(s, roundRect(38, 177, 62, 182, 2.5), 0.7);
	const marks = extra(s);
	return finish(s, '0 0 100 190', [body], marks);
}

/** A file icon 12 x 14 with a folded corner; `tint` washes it. */
export function fileIcon(seed: number, tint?: string): string {
	const s = sheet(seed);
	const shape: P[] = [[2, 1], [8, 1], [11, 4], [11, 13], [2, 13]];
	const marks = tint
		? part(s, () => {
				dab(s, shape, tint);
				loop(s, shape, 0.8);
				draw(s, [[8, 1.2], [8, 4], [10.8, 4]], 0.6);
			})
		: '';
	if (!tint) {
		loop(s, shape, 0.8);
		draw(s, [[8, 1.2], [8, 4], [10.8, 4]], 0.6);
	}
	return finish(s, '0 0 13 14', [shape], marks);
}

/** A folder icon 16 x 12, open or shut. */
export function folderIcon(seed: number, open: boolean): string {
	const s = sheet(seed);
	const back: P[] = [[1, 2], [6, 2], [7.5, 3.5], [15, 3.5], [15, 11], [1, 11]];
	const marks = part(s, () => {
		dab(s, back, '#f2d38a');
		loop(s, back, 0.8);
		if (open) {
			const flap: P[] = [[1, 11], [3.5, 6], [15.5, 6], [13.5, 11]];
			loop(s, flap, 0.7);
		}
	});
	return finish(s, '0 0 16 12', [back], marks);
}

/** A grabbed-file hand cursor is not drawn: the real pointer is the hand. A short caret mark for text fields, 2 x 10. */
export function caret(seed: number): string {
	const s = sheet(seed);
	draw(s, [[1, 0.5], [1, 9.5]], 0.9);
	return finish(s, '0 0 2 10', []);
}
