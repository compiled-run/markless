// The typewriter for the Elements "use what the element can already do" take: a writer's desk with a mint portable, its carriage (platen, knobs, margin scale), the return lever, the type guide, a mug of pencils and a crumpled sheet.
import { PINK, YELLOW, arc, dab, dot, draw, loop, shade, sheet, write } from './kit.ts';
import type { P } from '../../components/figures/ink/ink.ts';
import { ellipse, roundRect } from '../../components/figures/ink/desk.ts';
import { box, finish, onAccent } from './computed-chain-kit.ts';

// The scene is 240 x 206. Letters land at x 130 (the type guide), one column is 7.8 wide, the platen sits at y 74 to 92 and the desk top at y 184.
const STRIKE = 130;
const COLUMN = 7.8;
const DESK = 184;
const MINT = '#a8d5c2';
const CREAM = '#fbf6ea';
const CHROME = '#d8d3c8';

function desk(): string {
	const s = sheet(7101);
	const paper: P[][] = [];
	let marks = '';

	// The desk: its top edge, the front of the board and a little grain.
	draw(s, [[0, DESK], [240, DESK + 0.4]], 1.8);
	draw(s, [[0, 192], [240, 192.4]], 1.1);
	shade(s, box(0, 192.5, 240, 206), 0.6, 4);
	for (const [x, y, l] of [[18, 188, 40], [120, 187.5, 30], [190, 188.5, 36]] as const) draw(s, [[x, y], [x + l * 0.5, y - 0.4], [x + l, y + 0.2]], 0.5);

	// The body: the rail under the carriage, the cover and the front slope.
	const rail = box(52, 90, 212, 98);
	const body: P[] = [[48, 98], [216, 98], [222, 140], [228, 176], [36, 176], [42, 140]];
	dab(s, body, MINT);
	dab(s, rail, MINT);
	marks += onAccent(s, () => {
		loop(s, rail, 1.4);
		loop(s, body, 1.9);
		draw(s, [[46, 112], [218, 112]], 1.1);
		shade(s, [[214, 100], [218, 100], [226, 174], [220, 174]], -0.9, 1.6);
		// The ribbon spool covers.
		for (const x of [74, 190]) {
			loop(s, ellipse(x, 105, 14, 4.6, 22), 1.1);
			dot(s, x, 105, 1.4);
		}
		// The window over the typebars, fanned up to the guide.
		const window: P[] = [...arc(STRIKE + 4, 112, 26, 11, 180, 360, 14)];
		loop(s, window, 1.2);
		shade(s, window, -0.9, 1.4);
		for (let i = -5; i <= 5; i++) draw(s, [[STRIKE + 4 + i * 4.6, 111], [STRIKE + 4 + i * 1.2, 103]], 0.5);
		// The pointer under the margin scale.
		loop(s, [[STRIKE + 1.4, 98], [STRIKE + 6.4, 98], [STRIKE + 3.9, 93.5]], 0.9);
	});

	// The keys: three rows of round keys with chrome rims, then the space bar.
	const rows: [number, number, number][] = [[126, 70, 10], [140, 77, 10], [154, 84, 9]];
	for (const [y, x0, n] of rows)
		for (let i = 0; i < n; i++) {
			const x = x0 + i * 14;
			const rim = ellipse(x, y, 5.6, 5.2, 16);
			dab(s, rim, CREAM);
			marks += onAccent(s, () => {
				loop(s, rim, 1.1);
				draw(s, arc(x, y + 0.6, 4, 3.6, 20, 160, 8), 0.5);
				draw(s, [[x, y + 5.2], [x + 0.4, y + 7.5]], 0.6);
			});
		}
	const space = roundRect(96, 163, 176, 170, 3);
	dab(s, space, CREAM);
	marks += onAccent(s, () => loop(s, space, 1.1));

	// Rubber feet on the desk.
	for (const x of [54, 202]) {
		loop(s, roundRect(x, 176, x + 12, DESK, 2), 1.2);
		shade(s, box(x + 1, 177, x + 11, DESK - 1), -0.9, 1.6);
	}

	// A mug of pencils on the left.
	const mug = roundRect(8, 150, 34, DESK - 1, 3);
	const pencils: [P, P, string][] = [[[14, 152], [8, 118], YELLOW], [[22, 152], [24, 112], YELLOW], [[29, 152], [36, 124], PINK]];
	for (const [a, b, c] of pencils) {
		const dx = b[0] - a[0];
		const dy = b[1] - a[1];
		const len = Math.hypot(dx, dy);
		const [nx, ny] = [(-dy / len) * 2.2, (dx / len) * 2.2];
		const shaft: P[] = [[a[0] + nx, a[1] + ny], [b[0] + nx, b[1] + ny], [b[0] - nx, b[1] - ny], [a[0] - nx, a[1] - ny]];
		dab(s, shaft, c);
		const tip: P = [b[0] + (dx / len) * 6, b[1] + (dy / len) * 6];
		marks += onAccent(s, () => loop(s, shaft, 1));
		draw(s, [[b[0] + nx, b[1] + ny], tip, [b[0] - nx, b[1] - ny]], 1);
		dot(s, tip[0], tip[1], 0.9);
	}
	dab(s, mug, PINK);
	marks += onAccent(s, () => {
		loop(s, mug, 1.6);
		draw(s, arc(21, 150.5, 13, 2.4, 0, 180, 10), 0.8);
		shade(s, box(28, 153, 33, DESK - 3), -0.9, 1.7);
	});
	draw(s, [...arc(8, 166, 6, 8, 100, 260, 10)], 1.4);

	// A crumpled first try on the right.
	const ball: P[] = [[216, 172], [220, 164], [228, 161], [236, 165], [238, 174], [233, DESK - 1], [222, DESK - 1]];
	dab(s, ball, CREAM);
	marks += onAccent(s, () => {
		loop(s, ball, 1.3);
		draw(s, [[220, 168], [226, 171], [224, 176], [230, 179]], 0.7);
		draw(s, [[229, 164], [231, 170], [236, 171]], 0.7);
	});

	paper.push(body);
	return finish(s, '0 0 240 206', paper, marks);
}

// The carriage, 146 x 30: the platen, a knob at each end and the margin scale on the platen's top edge. Column 0 sits at x 36.
function carriage(): string {
	const s = sheet(7301);
	const platen = roundRect(30, 4, 136, 22, 7);
	const knobs = [ellipse(22, 13, 9.5, 9.5, 24), ellipse(140, 13, 5.6, 7, 16)];
	dab(s, platen, '#4a443c');
	for (const knob of knobs) dab(s, knob, CHROME);
	const marks = onAccent(s, () => {
		loop(s, platen, 1.6);
		for (const knob of knobs) loop(s, knob, 1.4);
		for (let i = -2; i <= 2; i++) draw(s, [[22 + i * 3.4, 6], [22 + i * 3.4, 20]], 0.5);
		dot(s, 140, 13, 1.2);
		draw(s, [[31.5, 13], [28, 13]], 1.2);
		draw(s, [[134.5, 13], [136, 13]], 1.2);
	});
	// The rubber is dark in both themes, so its sheen and the scale are drawn in cream.
	const sheen = sheet(7351);
	draw(sheen, [[38, 8.5], [128, 8.5]], 0.8);
	for (let c = 0; c <= 12; c++) {
		const x = 36 + c * COLUMN + COLUMN / 2;
		draw(sheen, [[x, 4.6], [x, c % 5 === 0 ? 10 : 7.4]], 0.7);
	}
	return finish(s, '0 0 146 30', [], `${marks}<path fill="${CREAM}" d="${sheen.ink}"/>`);
}

// The return lever, 32 x 60: a chrome arm rising from the left knob to a flat paddle on the left.
function lever(): string {
	const s = sheet(7401);
	const arm: P[] = [[22, 58], [20, 40], [19, 22], [14, 13], [4, 9], [2, 14], [10, 18], [14, 24], [15, 40], [17, 58]];
	const paddle = roundRect(1, 5, 13, 16, 3);
	dab(s, arm, CHROME);
	dab(s, paddle, CHROME);
	const marks = onAccent(s, () => {
		loop(s, arm, 1.4);
		loop(s, paddle, 1.4);
		draw(s, [[18, 50], [17.4, 30]], 0.6);
		for (const x of [4, 7, 10]) draw(s, [[x, 8], [x, 13]], 0.5);
	});
	return finish(s, '0 0 32 60', [], marks);
}

// The type guide, 14 x 22: a chrome fork in front of the platen that frames the letter being typed.
function guide(): string {
	const s = sheet(7501);
	const fork: P[] = [[1, 2], [3.4, 2], [3.4, 12], [10.6, 12], [10.6, 2], [13, 2], [13, 20], [1, 20]];
	dab(s, fork, CHROME);
	const marks = onAccent(s, () => loop(s, fork, 1));
	return finish(s, '0 0 14 22', [], marks);
}

write('el-typewriter-desk', desk());
write('el-typewriter-carriage', carriage());
write('el-typewriter-lever', lever());
write('el-typewriter-guide', guide());
