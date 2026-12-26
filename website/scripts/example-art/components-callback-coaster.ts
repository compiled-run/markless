// The rollercoaster for the Components "let a component tell you what happened" take: the station, the train's four cars with their riders, a lap bar, and the operator's panel.
import { PINK, YELLOW, arc, dot, draw, loop, shade, write } from './kit.ts';
import type { P } from '../../components/figures/ink/ink.ts';
import { ellipse } from '../../components/figures/ink/desk.ts';
import { BLUE, GREEN, RED, box } from './computed-chain-kit.ts';
import { GREY, HAIR, Paint, SKIN, WHITE, capsule, head } from './components-callback-people.ts';
import type { Face } from './components-callback-people.ts';

// The station is 400 x 300: roof to y 24, the rails at 208, the platform edge at 214, the panel from 228.
// Car n stands in an 80 x 110 cell from x 328 - 80n, y 104; its lap bar turns on (68, 64) in the cell.
const RAIL = 208;
const EDGE = 214;
const STEEL = '#c8bfae';
const CAR = '#e07a6a';
const SCREEN = '#2f3b2c';

// Digits as pen strokes, in a 6 x 10 box.
const DIGITS: Record<string, P[][]> = {
	'1': [[[1.5, 2.5], [3.5, 0], [3.5, 10]], [[1.5, 10], [5.5, 10]]],
	'2': [[[0.5, 2.5], [2, 0.3], [4.5, 0.5], [5.5, 2.8], [4.5, 5], [0.5, 10], [5.8, 10]]],
	'3': [[[0.5, 1], [5, 0.5], [2.5, 4.5], [5.2, 6], [5, 9], [2.5, 10], [0.3, 9]]],
	'4': [[[4, 10], [4, 0], [0.3, 7], [5.8, 7]]],
};

function digit(p: Paint, d: string, x: number, y: number, size = 1, themed = false) {
	for (const stroke of DIGITS[d] ?? []) {
		const pts = stroke.map(([u, v]): P => [x + u * size, y + v * size]);
		if (themed) draw(p.s, pts, 1.2 * size);
		else p.ink(() => draw(p.s, pts, 1.1 * size));
	}
}

function station(): string {
	const p = new Paint(9101);
	const s = p.s;

	// The sky behind: hills, a loop of track far off, and a cloud.
	draw(s, [[0, 150], [40, 138], [90, 146], [150, 132], [210, 142], [260, 136], [330, 146]], 1);
	loop(s, ellipse(118, 98, 24, 28, 28), 1.2);
	loop(s, ellipse(118, 98, 19, 23, 26), 0.8);
	for (const x of [104, 132]) draw(s, [[x, 118], [x, 140]], 1);
	draw(s, [[60, 126], [94, 124]], 1);
	draw(s, [[142, 124], [196, 120], [240, 104], [262, 100]], 1);
	draw(s, [[60, 131], [96, 129]], 0.7);
	const cloud: P[] = [...arc(236, 52, 18, 7, 180, 360, 10), ...arc(256, 54, 11, 6, 270, 450, 8), [218, 59]];
	p.fill(cloud, '#f2b8a8');
	p.ink(() => loop(s, cloud, 1));

	// The lift hill outside the station: two rails up to the top right, ties, the chain, the legs under it.
	const foot: P = [318, RAIL];
	const top: P = [400, 44];
	const along = (t: number, off = 0): P => [foot[0] + (top[0] - foot[0]) * t + off * 0.89, foot[1] + (top[1] - foot[1]) * t + off * 0.45];
	draw(s, [along(0, -4), along(1, -4)], 1.6);
	draw(s, [along(0, 4), along(1, 4)], 1.6);
	for (let t = 0.04; t < 1; t += 0.07) draw(s, [along(t, -6), along(t, 6)], 1);
	for (let t = 0.05; t < 1; t += 0.035) draw(s, [along(t), along(t + 0.015)], 1.2);
	for (const t of [0.3, 0.6, 0.9]) {
		const [x, y] = along(t, 5);
		draw(s, [[x, y], [x - 4, EDGE + 8]], 1.3);
		draw(s, [[x + 6, y - 6], [x + 14, EDGE + 8]], 1.1);
		draw(s, [[x - 2, (y + EDGE) / 2], [x + 10, (y + EDGE) / 2 - 4]], 0.8);
	}

	// The queue rails behind the train.
	for (const y of [150, 166]) draw(s, [[0, y], [304, y]], 1.4);
	for (const x of [20, 96, 172, 248, 304]) draw(s, [[x, 148], [x, 186]], 1.4);

	// The roof, its striped valance and the posts.
	const roof: P[] = [[0, 0], [336, 0], [336, 14], [0, 14]];
	p.part(roof, STEEL, 1.6, true);
	for (let i = 0; i < 14; i++) {
		const x0 = i * 24;
		const scallop: P[] = [[x0, 14], [x0 + 24, 14], ...arc(x0 + 12, 14, 12, 10, 0, 180, 10)];
		p.part(scallop, i % 2 ? WHITE : CAR, 1.1);
	}
	for (const x of [6, 330]) p.part(box(x - 3, 24, x + 3, EDGE), STEEL, 1.2);

	// The sign hanging from the roof: keep arms inside.
	p.ink(() => {
		draw(s, [[150, 24], [150, 32]], 1);
		draw(s, [[190, 24], [190, 32]], 1);
	});
	const sign: P[] = box(138, 32, 202, 72);
	p.part(sign, YELLOW, 1.5);
	p.ink(() => {
		// A rider in a car, arms in; an arm out of the car, struck through.
		loop(s, [[146, 60], [176, 60], [178, 66], [148, 66]], 1);
		loop(s, ellipse(158, 46, 4, 4, 10), 1);
		draw(s, [[158, 50], [158, 60]], 1.3);
		draw(s, [[158, 53], [164, 58]], 1.1);
		loop(s, ellipse(188, 48, 9, 9, 18), 1.3);
		draw(s, [[182, 54], [194, 42]], 1.3);
		draw(s, [[181, 48], [190, 48], [193, 45]], 1);
	});

	// The rails through the station, and the platform.
	draw(s, [[0, RAIL], [318, RAIL]], 1.8);
	draw(s, [[0, RAIL + 4], [318, RAIL + 4]], 1);
	for (let x = 4; x < 318; x += 14) draw(s, [[x, RAIL + 4], [x - 2, EDGE - 1]], 0.7);
	p.part([[0, EDGE], [336, EDGE], [336, EDGE + 4], [0, EDGE + 4]], YELLOW, 1.2);
	draw(s, [[0, EDGE + 13], [400, EDGE + 13]], 1);
	return p.done('0 0 400 228');
}

// The operator's panel, 400 x 72 from y 228: four lamp rings, numbered, the screen, and the Dispatch ring.
function panel(): string {
	const p = new Paint(9201);
	const s = p.s;
	const desk: P[] = [[8, 4], [392, 4], [398, 70], [2, 70]];
	p.part(desk, STEEL, 1.8);
	p.ink(() => shade(s, [[2, 64], [398, 64], [398, 70], [2, 70]], -0.9, 2.6));
	for (let n = 1; n <= 4; n++) {
		const x = 30 + (n - 1) * 40;
		p.part(ellipse(x, 20, 13, 13, 22), '#8d8577', 1.4);
		digit(p, String(n), x - 3, 36, 1);
	}
	p.part(box(172, 10, 302, 34), SCREEN, 1.6);
	p.part(ellipse(346, 26, 22, 21, 26), '#8d8577', 1.6);
	return p.done('0 0 400 72');
}

// A lamp, 26 x 26: off, then on.
function lamp(): string {
	const p = new Paint(9301);
	for (const [i, on] of [[0, false], [1, true]] as const) {
		const x = i * 26 + 13;
		p.part(ellipse(x, 13, 10, 10, 20), on ? '#7be07a' : '#4a5446', 1.3);
		p.ink(() => draw(p.s, arc(x - 2, 11, 5, 5, 200, 280, 5), 1));
	}
	return p.done('0 0 52 26');
}

// The Dispatch button, 48 x 48: dark until every bar is locked, then lit, then pushed in.
function dispatch(): string {
	const p = new Paint(9401);
	for (const [i, look] of [[0, 'off'], [1, 'lit'], [2, 'pushed']] as const) {
		const x = i * 48 + 24;
		const r = look === 'pushed' ? 15 : 17;
		p.part(ellipse(x, 24, 20, 19, 24), '#5c5448', 1.6);
		p.part(ellipse(x, 23, r, r - 1, 24), look === 'off' ? '#4f6a4a' : '#7be07a', 1.6);
		p.ink(() => draw(p.s, arc(x - 4, 19, r * 0.55, r * 0.45, 200, 290, 6), 1.3));
	}
	return p.done('0 0 144 48');
}

// The lap bar: a padded bar from its grip at the left to the hub it turns on at (56, 15). 64 x 30.
function bar(): string {
	const p = new Paint(9501);
	p.part(capsule([[12, 16], [56, 15]], 3.6), STEEL, 1.5);
	p.part(capsule([[8, 9], [9, 22]], 6), '#3a322b', 1.4);
	p.part(ellipse(56, 15, 6.5, 6.5, 14), '#8d8577', 1.5);
	p.ink(() => dot(p.s, 56, 15, 1.7));
	return p.done('0 0 64 30');
}

type Pair = { far: Face; near: Face; farTop: string; nearTop: string };

const PAIRS: Pair[] = [
	// Car 1: a dad in a turban and his daughter, who only just passed the height check.
	{
		far: { skin: SKIN[2], hair: 'turban', cloth: '#f4a259', beard: HAIR, mouth: 'tight', eyes: 'wide' },
		farTop: BLUE,
		near: { skin: SKIN[2], hair: 'pigtails', cloth: PINK, mouth: 'grin', eyes: 'dots' },
		nearTop: YELLOW,
	},
	// Car 2: two teenagers with braces, grinning.
	{
		far: { skin: SKIN[1], hair: 'buzz', mouth: 'braces', eyes: 'dots' },
		farTop: GREEN,
		near: { skin: SKIN[0], hair: 'ponytail', hairColour: '#c98f62', mouth: 'braces', eyes: 'dots' },
		nearTop: '#b8a6e0',
	},
	// Car 3: a grandmother in sunglasses, loving it, and her friend, less so.
	{
		far: { skin: SKIN[0], hair: 'side', hairColour: GREY, glasses: true, mouth: 'flat', eyes: 'wide', moustache: GREY },
		farTop: '#c9a06a',
		near: { skin: SKIN[3], hair: 'bob', hairColour: GREY, eyes: 'sunglasses', mouth: 'grin' },
		nearTop: PINK,
	},
	// Car 4: a woman with a shaved head and hoops, and a nervous man in glasses.
	{
		far: { skin: SKIN[1], hair: 'side', glasses: true, mouth: 'open', eyes: 'wide' },
		farTop: '#9cc3e4',
		near: { skin: SKIN[4], hair: 'shaved', earrings: true, mouth: 'smile', eyes: 'dots' },
		nearTop: RED,
	},
];

// One car of the train in its 80 x 110 cell at x0, nose to the right: riders, then the tub over their laps, then the wheels.
function car(p: Paint, x0: number, n: number, pair: Pair) {
	const s = p.s;
	const rider = (cx: number, cy: number, r: number, face: Face, top: string) => {
		p.part([[cx - r * 1.5, cy + r * 1.1], [cx + r * 1.5, cy + r * 1.1], [cx + r * 1.7, 66], [cx - r * 1.7, 66]], top, 1.4);
		p.part([[cx - r * 0.4, cy + r * 0.8], [cx + r * 0.4, cy + r * 0.8], [cx + r * 0.4, cy + r * 1.2], [cx - r * 0.4, cy + r * 1.2]], face.skin, 1);
		head(p, cx, cy, r, face);
	};
	const headrest = (x: number) => {
		p.part([[x - 8, 26], [x + 8, 26], [x + 9, 64], [x - 9, 64]], '#5c5448', 1.3);
	};
	headrest(x0 + 48);
	rider(x0 + 54, 33, 9.5, pair.far, pair.farTop);
	headrest(x0 + 26);
	rider(x0 + 32, 38, 10.5, pair.near, pair.nearTop);

	// The tub: a high back, a low side, and the nose at the front.
	const tub: P[] = [[x0 + 4, 52], [x0 + 12, 50], [x0 + 14, 62], [x0 + 64, 62], [x0 + 76, 66], [x0 + 78, 86], [x0 + 72, 98], [x0 + 6, 98], [x0 + 3, 86]];
	p.part(tub, CAR, 1.7);
	p.ink(() => {
		draw(s, [[x0 + 6, 80], [x0 + 76, 80]], 1);
		shade(s, [[x0 + 6, 82], [x0 + 77, 82], [x0 + 72, 97], [x0 + 7, 97]], -0.9, 3);
	});
	// The car's number on its side, on a white roundel.
	p.part(ellipse(x0 + 40, 71, 6.5, 6.5, 16), WHITE, 1.2);
	digit(p, String(n), x0 + 37, 66, 1);
	// The coupling, the axle, the wheels on the rail.
	p.part(box(x0 - 2, 88, x0 + 4, 92), STEEL, 1);
	for (const wx of [x0 + 18, x0 + 62]) {
		p.part(ellipse(wx, 101, 6, 6, 16), '#5c5448', 1.3);
		p.ink(() => dot(s, wx, 101, 1.4));
	}
	if (n === 1) {
		p.part(ellipse(x0 + 75, 74, 2.6, 3.4, 10), YELLOW, 1);
	}
}

function cars(): string {
	const p = new Paint(9601);
	PAIRS.forEach((pair, i) => car(p, i * 80, i + 1, pair));
	return p.done('0 0 320 110');
}

write('cp-coaster-station', station());
write('cp-coaster-panel', panel());
write('cp-coaster-lamp', lamp());
write('cp-coaster-dispatch', dispatch());
write('cp-coaster-bar', bar());
write('cp-coaster-cars', cars());
