// The capybara's extra poses, the balloon, the floor pump and the valve. Run from website/: node scripts/example-art/reading-tsui-cool-2.ts
import { ellipse, roundRect } from '../../components/figures/ink/desk.ts';
import { Drawing, curve, mirror, shift, turn } from './reading-tsui-value-2-kit.ts';
import type { P } from './reading-tsui-value-2-kit.ts';

const COAT = '#dcb68c';
const MUZZLE = '#c4966c';
const EAR = '#a87854';
const CHIN = '#efd6b4';
const STALK = '#a9cf8e';
const PINK = '#f2a0b5';
const PINK_DEEP = '#dc7f98';
const BLUE = '#a9cfe6';
const STEEL = '#d8dbe0';
const BRASS = '#f0cf7c';
const MID = 150;
const name = (part: string) => `reading-tsui-cool-2-${part}`;

interface Pose {
	/** Chin: below 0 a dip, 1 all the way up. */
	lift?: number;
	/** Ear turns, left and right, in degrees from rest. */
	ears?: [number, number];
	/** Where the pupils go. */
	look?: P;
	/** How far the lids are down: 0 as at rest, 1 shut, below 0 wide. */
	lids?: number;
	/** The stalk's extra tilt; below 0 is up. */
	grass?: number;
}
const POSES: Pose[] = [
	{},
	{ look: [-5, 1], ears: [-26, 0] },
	{ look: [-4, 1], lids: 0.45, grass: 12 },
	{ look: [2, -4], lids: -0.3, ears: [10, 26], grass: -6 },
	{ look: [0, -5], lids: -0.45, lift: 0.15, ears: [-12, -12], grass: 6 },
	{ look: [0, 0], lids: 0.6, lift: 0.05, ears: [30, 30], grass: 16 },
	{ lift: -0.35, lids: 1, ears: [16, 16], grass: 14 },
	{ lift: 0.35, lids: 0.6, grass: 4 },
	{ lift: 1.2, lids: 0.5, ears: [-8, -8], grass: -10 },
	{ lift: 1, lids: 0.5 },
];

const fur = (d: Drawing, marks: [number, number, number][]) => {
	for (const [x, y, deg] of marks)
		for (const side of [-1, 1]) {
			const from: P = [MID + side * x, y];
			d.line(curve(turn([from, [from[0] + side, from[1] + 3.5], [from[0], from[1] + 7]], side * deg, from), false, 4), 1.3);
		}
};

function head(d: Drawing, { lift = 0, ears = [0, 0], look = [0, 0], lids = 0, grass = 0 }: Pose) {
	const eyes = 152 - lift * 9;
	const nose = 200 - lift * 28;
	const jaw = 256 - lift * 6;
	const crown = 105 - lift + Math.max(0, lift) * 5;

	([-1, 1] as const).forEach((side, i) => {
		const at: P = [MID + side * 60, crown + 12];
		const ear = (rx: number, ry: number, dy: number) => turn(ellipse(at[0], at[1] - 8 + dy, rx, ry, 30), side * (24 + ears[i]!), at);
		d.piece(ear(15, 18, 0), COAT, 2.3);
		d.fill(ear(8, 11, 2), EAR);
	});
	d.piece(curve(mirror([[0, crown], [38, crown + 1], [66, crown + 12], [80, crown + 36], [86, 172], [90, 206], [84, 236 - lift * 3], [56, jaw - 2], [0, jaw]], MID)), COAT, 2.7);
	d.shade(curve([[228, 178], [238, 206], [232, 234], [206, 251], [214, 236], [226, 210]]), -0.9, 4.5);
	fur(d, [[10, crown + 9, 0], [27, crown + 12, -6], [0.5, crown + 20, 0], [72, 186, -8], [76, 204, -6], [70, 222, 0]]);
	if (lift > 0.1) {
		d.fill(curve(mirror([[0, nose + 38], [40, nose + 34], [56, jaw - 14], [38, jaw - 5], [0, jaw - 3]], MID)), CHIN);
		d.line(curve([[MID - 40, jaw - 5], [MID, jaw - 1], [MID + 40, jaw - 5]], false), 1.3);
	}
	d.piece(curve(mirror([[0, nose - 30], [32, nose - 27], [54, nose - 8], [62, nose + 18], [50, nose + 42], [22, nose + 49], [0, nose + 48]], MID)), MUZZLE, 2.2);
	for (const side of [-1, 1]) {
		d.solid(turn(ellipse(MID + side * 21, nose - 7, 7.5, 5 * (1 + Math.max(0, lift) * 0.25), 20), side * -28, [MID + side * 21, nose - 7]));
		for (const [x, y] of [[36, 12], [43, 21], [32, 24]] as const) d.solid(ellipse(MID + side * x, nose + y, 1.5, 1.5, 8));
	}
	const lip = nose + 27;
	d.line([[MID, nose + 4], [MID, lip]], 2);
	const smirk = Math.max(0, lift) * 5;
	const tilt = -10 - lift * 26 + grass;
	const stalk = turn(curve([[MID + 20, lip + 5], [MID + 44, lip + 7], [MID + 70, lip + 13]], false), tilt, [MID + 20, lip + 5]);
	const tip = stalk.at(-1)!;
	d.fill([...shift(stalk, 0, -1.8), ...shift(stalk, 0, 1.8).reverse()], STALK);
	d.line(shift(stalk, 0, 2), 1.3);
	d.piece(turn(ellipse(tip[0] + 7, tip[1], 10, 5, 20), tilt + 22, tip), STALK, 1.6);
	d.line(curve([[MID - 31, lip + 3], [MID - 16, lip + 9], [MID, lip], [MID + 16, lip + 9 - smirk / 2], [MID + 31, lip + 3 - smirk]], false), 2.2);

	for (const side of [-1, 1]) {
		const x = MID + side * 58;
		const drop = lids * 9;
		d.fill(ellipse(x, eyes, 11, 9, 24), '#fffaf0');
		d.edge(ellipse(x, eyes, 11, 9, 24), 1.8);
		const pupil: P = [x - side * 1.5 + look[0], eyes + 1.5 + look[1] * 0.8];
		d.solid(ellipse(pupil[0], pupil[1], 5.4, 5.6, 18));
		d.fill(ellipse(pupil[0] + 2, pupil[1] - 2, 1.7, 1.7, 10), '#fffaf0');
		d.fill(curve([[x - 12, eyes - 1 + drop], [x - 11.5, eyes - 8], [x, eyes - 12], [x + 11.5, eyes - 8], [x + 12, eyes - 1 + drop], [x, eyes - 2 + drop]]), COAT);
		d.line(curve([[x - 13, eyes + drop * 0.9], [x, eyes - 2 + drop], [x + 13, eyes + drop * 0.9]], false), 2.6);
	}
}

function heads() {
	const d = new Drawing(4300);
	POSES.forEach((pose, i) => {
		d.seed = 4300;
		d.frame(i * 220 - 40, () => head(d, pose));
	});
	d.save(name('head'), `0 84 ${220 * POSES.length} 184`);
}

// Four stages in 120 x 140 frames, the neck at 60, 132: limp, a pear, round, and tight as a drum.
function balloon() {
	const d = new Drawing(6100);
	const stages: P[][] = [
		curve([[54, 124], [44, 104], [28, 84], [10, 76], [4, 58], [18, 46], [36, 52], [54, 68], [68, 92], [66, 124]]),
		curve(mirror([[0, 26], [26, 32], [38, 54], [32, 82], [14, 108], [6, 124]], 60)),
		curve(mirror([[0, 12], [34, 20], [49, 50], [41, 86], [18, 114], [6, 124]], 60)),
		curve(mirror([[0, 4], [38, 13], [55, 48], [48, 88], [22, 116], [6, 124]], 60)),
	];
	stages.forEach((shape, i) => {
		d.seed = 6100 + i * 20;
		d.frame(i * 120, () => {
			d.piece(shape, PINK, i ? 2.8 : 4);
			if (i === 0) {
				d.line(curve([[18, 62], [34, 66], [50, 84]], false), 3);
				d.line(curve([[26, 74], [40, 84], [52, 102]], false), 2.4);
			} else {
				const r = [0, 24, 34, 39][i]!;
				d.fill(turn(ellipse(60 - r * 0.62, 50 - r * 0.42, 7 + i, 13 + i, 20), 28, [60 - r * 0.62, 50 - r * 0.42]), '#fffaf0', 0.75);
				d.shade(curve([[60 + r, 46], [60 + r * 1.1, 66], [60 + r * 0.7, 92], [60 + r * 0.5, 84], [60 + r * 0.8, 62]]), -0.9, 5);
			}
			if (i < 3) for (const x of [56, 64]) d.line([[x, 112], [x - (x - 60) * 0.3, 122]], 1.6);
			d.piece(roundRect(50, 121, 70, 133, 4), PINK_DEEP, 2.4);
		});
	});
	d.save(name('balloon'), '0 0 480 140');
}

// The hose, 30 x 200, hanging from the balloon's neck.
const tube = (d: Drawing, path: P[], w = 9) => {
	const line = curve(path, false);
	const side = (k: number) => line.map((p, i) => {
		const [a, b] = [line[Math.max(0, i - 1)]!, line[Math.min(line.length - 1, i + 1)]!];
		const l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
		return [p[0] - ((b[1] - a[1]) / l) * k, p[1] + ((b[0] - a[0]) / l) * k] as P;
	});
	d.fill([...side(-w / 2), ...side(w / 2).reverse()], BLUE);
	d.line(side(-w / 2), 2, 'page');
	d.line(side(w / 2), 2.2, 'page');
};
function hose() {
	const d = new Drawing(6300);
	tube(d, [[15, 0], [13, 30], [17, 70], [13, 120], [15, 200]]);
	d.save(name('hose'), '0 0 30 200');
	const floor = new Drawing(6350);
	tube(floor, [[4, 40], [22, 47], [40, 40], [62, 34], [96, 34]]);
	floor.save(name('floor'), '0 0 96 60');
}

// The pump is 104 x 250. The T handle and its rod slide 78 down into the barrel.
function pump() {
	const h = new Drawing(6400);
	h.piece(roundRect(47, 22, 57, 160, 3), STEEL, 2);
	h.line([[50, 40], [50, 150]], 1);
	h.piece(roundRect(42, 24, 62, 36, 4), BRASS, 2);
	h.piece(roundRect(4, 5, 100, 27, 11, 7), PINK, 2.8);
	for (const x of [15, 22, 29, 75, 82, 89]) h.line(curve([[x, 9], [x + 1.5, 16], [x, 23]], false), 1.5);
	h.line(curve([[36, 11], [50, 9.5], [66, 11]], false), 1.3);
	h.save(name('handle'), '0 0 104 250');

	const b = new Drawing(6500);
	for (const side of [-1, 1]) b.piece(curve([[52 + side * 8, 222], [52 + side * 30, 226], [52 + side * 49, 234], [52 + side * 49, 244], [52 + side * 10, 245]]), BRASS, 2.4);
	b.piece(roundRect(34, 112, 70, 236, 7), BLUE, 2.7);
	b.shade([[60, 126], [69, 126], [69, 230], [60, 230]], -0.9, 4.5);
	b.line([[41, 126], [41, 214]], 1.6);
	b.piece(roundRect(29, 104, 75, 119, 5), BRASS, 2.4);
	b.piece(roundRect(28, 226, 76, 241, 5), BRASS, 2.4);
	b.piece(roundRect(72, 219, 90, 231, 4), STEEL, 2);
	b.piece(roundRect(38, 154, 66, 186, 4), '#fff4d6', 1.7);
	// A little snowflake for a badge.
	for (const deg of [0, 60, 120]) b.line(turn([[52, 160], [52, 180]], deg, [52, 170]), 1.8);
	b.save(name('barrel'), '0 0 104 250');
}

// The valve, 60 x 60: a brass body on the hose with a pink wing on top.
function valve() {
	const d = new Drawing(6600);
	d.piece(roundRect(6, 32, 54, 48, 5), STEEL, 2.3);
	d.piece(curve(mirror([[0, 24], [14, 28], [18, 40], [12, 53], [0, 56]], 30)), BRASS, 2.4);
	d.save(name('valve'), '0 0 60 60');
	const w = new Drawing(6650);
	w.piece(curve([[30, 23], [20, 13], [6, 12], [5, 24], [18, 31], [30, 30], [42, 31], [55, 24], [54, 12], [40, 13]]), PINK, 2.5);
	w.piece(ellipse(30, 26, 5.5, 5.5, 20), BRASS, 1.9);
	w.save(name('wing'), '0 0 60 60');
}

heads();
balloon();
hose();
pump();
valve();
