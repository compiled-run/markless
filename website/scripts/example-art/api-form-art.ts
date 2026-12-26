// The API routes "a form can post straight to an endpoint" round: an arcade cabinet beside a high-score board on the wall.
// Run from website/: node --experimental-strip-types scripts/example-art/api-form-art.ts
import { BLUE, PINK, YELLOW, box, dab, dot, draw, ellipse, finish, loop, part, roundRect, sheet } from './pages-run-kit.ts';
import type { P } from './pages-run-kit.ts';
import { shade, write } from './kit.ts';

const BODY = '#b9a7d6';
const DECK = '#d8cdea';
const BOARD = '#f3ecdd';

/** The arcade, 200 x 150: the cabinet on the left (screen 24..86 x 31..81, reels and button on the deck at y 88..112), the score board and a paper on the wall on the right. */
function scene(): string {
	const s = sheet(5101);
	let marks = '';
	const screen = roundRect(21, 29, 89, 84, 3);
	const paperNote: P[] = [[110, 99], [192, 98], [193, 141], [111, 142]];
	draw(s, [[0, 141], [200, 141]], 1.3);
	draw(s, [[0, 136], [12, 136]], 0.6);
	draw(s, [[98, 136], [200, 136]], 0.6);
	marks += part(s, () => {
		const body: P[] = [[14, 6], [96, 6], [96, 26], [92, 86], [98, 90], [98, 140], [12, 140], [12, 90], [18, 86], [14, 26]];
		dab(s, [[14, 6], [96, 6], [96, 29], [14, 29]], BODY);
		dab(s, [[14, 29], [21, 29], [21, 86], [18, 86], [14, 29]], BODY);
		dab(s, [[89, 29], [96, 29], [92, 86], [89, 86]], BODY);
		dab(s, [[18, 84], [92, 84], [98, 90], [98, 140], [12, 140], [12, 90]], BODY);
		loop(s, body, 1.8);
		const marquee = box(17, 8, 93, 24);
		dab(s, marquee, YELLOW);
		loop(s, marquee, 1.1);
		loop(s, roundRect(20, 28, 90, 84, 4), 1.3);
		const deck = box(13, 88, 97, 112);
		dab(s, deck, DECK);
		loop(s, deck, 1.2);
		draw(s, [[13, 111], [97, 111]], 0.8);
		for (const x of [24, 38, 52]) {
			dab(s, box(x, 90, x + 12, 109), '#fbf6ec');
			loop(s, box(x, 90, x + 12, 109), 1);
			draw(s, [[x + 1, 99.5], [x + 11, 99.5]], 0.3);
		}
		loop(s, ellipse(80, 99, 9.5, 8.5, 28), 1.2);
		shade(s, box(13, 112, 97, 118), -0.9, 2.2);
		const door = box(42, 118, 68, 136);
		loop(s, door, 1);
		for (const x of [47, 58]) {
			dab(s, box(x, 122, x + 5, 130), '#f6d77a');
			loop(s, box(x, 122, x + 5, 130), 0.8);
			draw(s, [[x + 2.5, 123.5], [x + 2.5, 128.5]], 0.8);
		}
		shade(s, [[92, 30], [96, 26], [92, 86]], -0.9, 1.8);
		const frame = box(108, 8, 194, 92);
		dab(s, frame, BOARD);
		loop(s, frame, 1.8);
		const header = box(110, 10, 192, 21);
		dab(s, header, PINK);
		loop(s, header, 0.9);
		for (let row = 1; row < 6; row++) draw(s, [[112, 21 + row * 11.6], [190, 21 + row * 11.6]], 0.35);
		dot(s, 151, 4, 1.4);
		draw(s, [[151, 4], [112, 8]], 0.6);
		draw(s, [[151, 4], [190, 8]], 0.6);
	});
	marks += part(s, () => {
		for (const [x, y] of [[28, 36], [82, 35], [27, 74], [83, 72]] as const) {
			draw(s, [[x - 1.6, y], [x + 1.6, y]], 0.5);
			draw(s, [[x, y - 1.6], [x, y + 1.6]], 0.5);
		}
		draw(s, [[26, 79], [36, 76], [46, 78], [58, 75], [70, 77], [84, 74]], 0.6);
	});
	loop(s, paperNote, 1.1);
	draw(s, [[182, 98], [193, 107]], 0.5);
	return finish(s, '0 0 200 150', [screen, paperNote], marks);
}

/** A little rocket, 16 x 26, nose up. */
function rocket(): string {
	const s = sheet(5111);
	const hull: P[] = [[8, 1], [12, 6], [13, 18], [3, 18], [4, 6]];
	const marks = part(s, () => {
		dab(s, hull, '#f3ecdd');
		loop(s, hull, 1);
		dab(s, ellipse(8, 10, 2.4, 2.4, 14), BLUE);
		loop(s, ellipse(8, 10, 2.4, 2.4, 16), 0.8);
		dab(s, [[3, 14], [0.5, 21], [4, 19]], PINK);
		loop(s, [[3, 14], [0.5, 21], [4, 19]], 0.8);
		dab(s, [[13, 14], [15.5, 21], [12, 19]], PINK);
		loop(s, [[13, 14], [15.5, 21], [12, 19]], 0.8);
	});
	return finish(s, '0 0 16 22', [], marks);
}

/** The rocket's flame, 10 x 12. */
function flame(): string {
	const s = sheet(5121);
	const outer: P[] = [[1, 0], [9, 0], [7, 6], [5, 12], [3, 6]];
	const marks = part(s, () => {
		dab(s, outer, YELLOW);
		loop(s, outer, 0.8);
		dab(s, [[3.5, 0.5], [6.5, 0.5], [5, 6]], '#f2a65a');
	});
	return finish(s, '0 0 10 12', [], marks);
}

/** The big round button cap, 20 x 18: its face and the skirt under it. */
function button(): string {
	const s = sheet(5131);
	const marks = part(s, () => {
		dab(s, ellipse(10, 10, 8.5, 7, 24), '#e88aa8');
		dab(s, ellipse(10, 8, 8.5, 6.5, 24), PINK);
		loop(s, ellipse(10, 8, 8.5, 6.5, 28), 1.1);
		draw(s, [[1.5, 8.5], [1.8, 11], [5, 15.5], [10, 16.8], [15, 15.5], [18.2, 11], [18.5, 8.5]], 1);
		draw(s, [[5, 5], [8, 3.4]], 0.7);
	});
	return finish(s, '0 0 20 18', [], marks);
}

/** A paper slip, 26 x 12, for the request on its way. */
function slip(): string {
	const s = sheet(5141);
	const outer: P[] = [[1, 2], [25, 1], [25, 11], [2, 11]];
	loop(s, outer, 0.9);
	return finish(s, '0 0 26 12', [outer]).replace('<svg ', '<svg preserveAspectRatio="none" ');
}

/** A wash for the row that is yours, stretched to its line. */
function lit(): string {
	const s = sheet(5151);
	return finish(s, '0 0 100 12', [], part(s, () => dab(s, [[1, 2], [99, 1], [98, 11], [2, 10.5]], YELLOW))).replace('<svg ', '<svg preserveAspectRatio="none" ');
}

const whole = scene();
write('api-form-cabinet', whole.replace('viewBox="0 0 200 150"', 'viewBox="4 0 100 150"'));
write('api-form-wall', whole.replace('viewBox="0 0 200 150"', 'viewBox="101.5 0 100 150"'));
write('api-form-rocket', rocket());
write('api-form-flame', flame());
write('api-form-button', button());
write('api-form-slip', slip());
write('api-form-lit', lit());
