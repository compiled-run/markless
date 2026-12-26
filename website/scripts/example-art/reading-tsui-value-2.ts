// The capybara, its sunglasses and their peg. Run from website/: node scripts/example-art/reading-tsui-value-2.ts
import { ellipse, roundRect } from '../../components/figures/ink/desk.ts';
import { Drawing, curve, mirror, shift, turn } from './reading-tsui-value-2-kit.ts';
import type { P } from './reading-tsui-value-2-kit.ts';

const COAT = '#dcb68c';
const MUZZLE = '#c4966c';
const EAR = '#a87854';
const CHIN = '#efd6b4';
const STALK = '#a9cf8e';
const MID = 150;

// Short fur flicks, each following the lie of the coat.
const fur = (d: Drawing, marks: [number, number, number][], long = 7) => {
	for (const [x, y, deg] of marks)
		for (const side of [-1, 1]) {
			const from: P = [MID + side * x, y];
			d.line(curve(turn([from, [from[0] + side, from[1] + long / 2], [from[0], from[1] + long]], side * deg, from), false, 4), 1.3);
		}
};

function body() {
	const d = new Drawing(4100);
	const trunk = curve(mirror([[0, 205], [58, 212], [92, 240], [112, 285], [116, 322], [100, 337], [0, 338]], MID));
	d.piece(trunk, COAT, 2.6);
	d.shade(curve([[236, 262], [258, 290], [263, 322], [248, 334], [236, 330], [246, 300]]), -0.9, 4.5);
	fur(d, [[84, 262, -14], [98, 280, -10], [90, 298, -6], [70, 284, -4], [102, 308, 0], [16, 284, 0], [28, 300, 0]], 9);
	for (const side of [-1, 1]) {
		const x = MID + side * 44;
		d.line(curve([[x + side * 27, 276], [x + side * 30, 298], [x + side * 28, 318]], false), 1.8);
		d.line(curve([[x - side * 25, 290], [x - side * 26, 304], [x - side * 26, 318]], false), 1.6);
		d.piece(curve([[x - 30, 330], [x - 26, 317], [x, 312], [x + 26, 317], [x + 30, 330], [x + 24, 340], [x, 342], [x - 24, 340]]), MUZZLE, 2.2);
		for (const toe of [-10, 9]) d.line([[x + toe, 327], [x + toe, 339]], 1.7);
	}
	d.save('reading-tsui-value-2-body', '0 0 300 345');
}

// How far the chin is up, one drawing each: a dip as the glasses land, level, then up and a touch past.
const LIFTS = [-0.35, 0, 0.35, 0.7, 1, 1.2];
const BOX = { x: 40, y: 84, w: 220, h: 184 };

function head(d: Drawing, lift: number) {
	const eyes = 152 - lift * 9;
	const nose = 200 - lift * 28;
	const jaw = 256 - lift * 6;
	const crown = 105 - lift * 1 + Math.max(0, lift) * 5;
	const flick = lift < 0 ? 14 : -lift * 9;

	for (const side of [-1, 1]) {
		const at: P = [MID + side * 60, crown + 12];
		const ear = (rx: number, ry: number, dy: number) => turn(ellipse(at[0], at[1] - 8 + dy, rx, ry, 30), side * (24 + flick), at);
		d.piece(ear(15, 18, 0), COAT, 2.3);
		d.fill(ear(8, 11, 2), EAR);
	}
	const skull = curve(mirror([[0, crown], [38, crown + 1], [66, crown + 12], [80, crown + 36], [86, 172], [90, 206], [84, 236 - lift * 3], [56, jaw - 2], [0, jaw]], MID));
	d.piece(skull, COAT, 2.7);
	d.shade(curve([[228, 178], [238, 206], [232, 234], [206, 251], [214, 236], [226, 210]]), -0.9, 4.5);
	fur(d, [[10, crown + 9, 0], [27, crown + 12, -6], [0.5, crown + 20, 0], [72, 186, -8], [76, 204, -6], [70, 222, 0]]);

	// The underside of the jaw comes into view as the chin goes up.
	if (lift > 0.1) {
		const under = curve(mirror([[0, nose + 38], [40, nose + 34], [56, jaw - 14], [38, jaw - 5], [0, jaw - 3]], MID));
		d.fill(under, CHIN);
		d.line(curve([[MID - 40, jaw - 5], [MID, jaw - 1], [MID + 40, jaw - 5]], false), 1.3);
	}
	const snout = curve(mirror([[0, nose - 30], [32, nose - 27], [54, nose - 8], [62, nose + 18], [50, nose + 42], [22, nose + 49], [0, nose + 48]], MID));
	d.piece(snout, MUZZLE, 2.2);
	for (const side of [-1, 1]) {
		const open = 1 + Math.max(0, lift) * 0.25;
		d.solid(turn(ellipse(MID + side * 21, nose - 7, 7.5, 5 * open, 20), side * -28, [MID + side * 21, nose - 7]));
		for (const [x, y] of [[36, 12], [43, 21], [32, 24]] as const) d.solid(ellipse(MID + side * x, nose + y, 1.5, 1.5, 8));
	}
	const lip = nose + 27;
	d.line([[MID, nose + 4], [MID, lip]], 2);
	const smirk = Math.max(0, lift) * 5;
	const right: P = [MID + 31, lip + 3 - smirk];
	// The stalk of grass it is chewing tips up with the chin.
	const stalk = turn(curve([[MID + 20, lip + 5], [MID + 44, lip + 7], [MID + 70, lip + 13]], false), -10 - lift * 26, [MID + 20, lip + 5]);
	const tip = stalk.at(-1)!;
	const ribbon: P[] = [...shift(stalk, 0, -1.8), ...shift(stalk, 0, 1.8).reverse()];
	d.fill(ribbon, STALK);
	d.line(shift(stalk, 0, 2), 1.3);
	d.piece(turn(ellipse(tip[0] + 7, tip[1], 10, 5, 20), 12 - lift * 26, tip), STALK, 1.6);
	d.line(curve([[MID - 31, lip + 3], [MID - 16, lip + 9], [MID, lip], [MID + 16, lip + 9 - smirk / 2], right], false), 2.2);

	for (const side of [-1, 1]) {
		const x = MID + side * 58;
		d.fill(ellipse(x, eyes, 11, 9, 24), '#fffaf0');
		d.edge(ellipse(x, eyes, 11, 9, 24), 1.8);
		d.solid(ellipse(x - side * 1.5, eyes + 1.5, 5.6, 6, 18));
		d.fill(ellipse(x - side * 1.5 + 2, eyes - 0.5, 1.7, 1.7, 10), '#fffaf0');
		// Heavy lids: nothing surprises it.
		d.fill(curve([[x - 12, eyes - 1], [x - 9, eyes - 10], [x, eyes - 12], [x + 9, eyes - 10], [x + 12, eyes - 1], [x, eyes - 2]]), COAT);
		d.line(curve([[x - 13, eyes], [x, eyes - 2], [x + 13, eyes]], false), 2.6);
	}
}

function heads() {
	const d = new Drawing(4300);
	LIFTS.forEach((lift, i) => {
		d.seed = 4300;
		d.frame(i * BOX.w - BOX.x, () => head(d, lift));
	});
	d.save('reading-tsui-value-2-head', `0 ${BOX.y} ${BOX.w * LIFTS.length} ${BOX.h}`);
}

// Square steps all the way round: 19 blocks wide, 6 deep.
const BLOCK = 8.4;
const steps = (cells: [number, number][]): P[] => cells.map(([x, y]) => [x * BLOCK + 3, y * BLOCK + 3]);
const LEFT: [number, number][] = [[0, 0], [19, 0], [19, 1.2], [18, 1.2], [18, 3], [17, 3], [17, 4], [16, 4], [16, 5], [12, 5], [12, 4], [11, 4], [11, 3], [10, 3], [10, 1.4], [9, 1.4], [9, 3], [8, 3], [8, 4], [7, 4], [7, 5], [3, 5], [3, 4], [2, 4], [2, 3], [1, 3], [1, 1.2], [0, 1.2]];
const glint = (x: number): [number, number][] => [[x, 1.2], [x + 1, 1.2], [x + 1, 2], [x + 2, 2], [x + 2, 3], [x + 3, 3], [x + 3, 4], [x + 2, 4], [x + 2, 3], [x + 1, 3], [x + 1, 2], [x, 2]];

function glasses() {
	const d = new Drawing(4700);
	d.solid(steps(LEFT));
	d.chalk(steps(LEFT));
	for (const x of [3, 5, 12, 14]) d.fill(steps(glint(x)), '#fffaf0');
	d.save('reading-tsui-value-2-glasses', '0 0 166 48');
}

function peg() {
	const d = new Drawing(4800);
	d.piece(roundRect(4, 4, 76, 30, 8), '#f0c9a0', 2.2);
	d.line(curve([[12, 13], [26, 11], [40, 13]], false), 1.1);
	d.line(curve([[46, 23], [58, 21], [69, 23]], false), 1.1);
	for (const x of [12, 68]) d.solid(ellipse(x, 17, 2, 2, 10));
	d.piece(ellipse(40, 21, 9, 10, 24), '#f2a0b5', 2.2);
	d.line(curve([[35, 19], [38, 15], [43, 15]], false), 1.4);
	d.save('reading-tsui-value-2-peg', '0 0 80 36');
}

body();
heads();
glasses();
peg();
