// The stadium wave for Elements "One handle for many elements": a two-tier stand of twelve fans, each sitting, rising and up with arms high, the tier walls in front of them, the roof with its floodlights and the pitch below.
import { YELLOW, arc, dab, dot, draw, loop, shade, sheet, write } from './kit.ts';
import type { P } from '../../components/figures/ink/ink.ts';
import type { Sheet } from './kit.ts';
import { ellipse, roundRect } from '../../components/figures/ink/desk.ts';
import { BLUE, GREEN, box, finish, onAccent } from './computed-chain-kit.ts';

// One fan's cell is 60 x 110; the tier wall covers y 94 to 110, so bodies run down behind it.
const W = 60;
const H = 110;
const WALL = 94;
const GREY = '#d8d6d0';

const SKIN = ['#f7dcc4', '#eec39a', '#d9a273', '#b97e50', '#8f5a35'];
const HAIR = { black: '#3f352e', brown: '#6b4a32', grey: '#cfc9bd', ginger: '#d08a4a', blond: '#ecd38e' };

type Hair = 'afro' | 'cap' | 'pony' | 'bald' | 'braid' | 'hijab' | 'bobble' | 'locs' | 'curly' | 'bob' | 'bun' | 'short';

interface Fan {
	seed: number;
	skin: string;
	hair: Hair;
	hairTone: string;
	shirt: string;
	scarf?: boolean;
	beard?: boolean;
	glasses?: boolean;
	paint?: boolean;
	flag?: boolean;
	child?: boolean;
	older?: boolean;
	small?: boolean;
}

// Page order: the stand is filled a column at a time, back tier then front tier.
const CROWD: Fan[] = [
	{ seed: 11, skin: SKIN[4], hair: 'afro', hairTone: HAIR.black, shirt: YELLOW, scarf: true },
	{ seed: 23, skin: SKIN[1], hair: 'cap', hairTone: HAIR.grey, shirt: BLUE, glasses: true, older: true },
	{ seed: 37, skin: SKIN[2], hair: 'pony', hairTone: HAIR.brown, shirt: BLUE, paint: true },
	{ seed: 41, skin: SKIN[0], hair: 'bald', hairTone: HAIR.ginger, shirt: YELLOW, beard: true, scarf: true },
	{ seed: 53, skin: SKIN[3], hair: 'braid', hairTone: HAIR.black, shirt: YELLOW, flag: true },
	{ seed: 67, skin: SKIN[2], hair: 'short', hairTone: HAIR.black, shirt: BLUE, beard: true, child: true },
	{ seed: 71, skin: SKIN[1], hair: 'hijab', hairTone: BLUE, shirt: YELLOW, scarf: true },
	{ seed: 83, skin: SKIN[0], hair: 'bobble', hairTone: YELLOW, shirt: BLUE, small: true },
	{ seed: 97, skin: SKIN[4], hair: 'locs', hairTone: HAIR.black, shirt: BLUE, glasses: true },
	{ seed: 101, skin: SKIN[3], hair: 'curly', hairTone: HAIR.black, shirt: YELLOW, scarf: true },
	{ seed: 113, skin: SKIN[1], hair: 'bob', hairTone: HAIR.grey, shirt: BLUE, glasses: true, older: true, scarf: true },
	{ seed: 127, skin: SKIN[0], hair: 'bun', hairTone: HAIR.blond, shirt: YELLOW, paint: true },
];

// How far up each pose lifts the fan, and where the hands go, from the shoulder.
const POSES = [
	{ lift: 0, hands: [[-15, 30], [15, 30]] },
	{ lift: 9, hands: [[-23, -6], [23, -6]] },
	{ lift: 20, hands: [[-21, -36], [21, -36]] },
] as const;

const sleeve = (a: P, b: P, r: number): P[] => {
	const [dx, dy] = [b[0] - a[0], b[1] - a[1]];
	const len = Math.hypot(dx, dy) || 1;
	const [nx, ny] = [(-dy / len) * r, (dx / len) * r];
	return [[a[0] + nx, a[1] + ny], [b[0] + nx, b[1] + ny], [b[0] - nx, b[1] - ny], [a[0] - nx, a[1] - ny]];
};

// One fan in one pose, drawn into the cell at (ox, oy).
function fan(s: Sheet, f: Fan, pose: number, ox: number, oy: number, paper: P[][], marks: string[]): void {
	const { lift, hands } = POSES[pose] ?? POSES[0];
	const small = f.small ? 0.88 : 1;
	const cx = ox + W / 2;
	const child = f.child ? 18 : 0;
	const raise = f.child ? Math.min(lift, 12) : lift;
	const hy = oy + 52 + child - raise;
	const [rx, ry] = [11 * small, 13 * small];
	const sh = hy + ry + 7;
	const bottom = oy + H - 6;

	// The body, behind everything else on the fan.
	const body: P[] = [[cx - 6, hy + ry - 2], [cx - 17 * small, sh], [cx - 20 * small, sh + 10], [cx - 20 * small, bottom], [cx + 20 * small, bottom], [cx + 20 * small, sh + 10], [cx + 17 * small, sh], [cx + 6, hy + ry - 2]];
	const head = ellipse(cx, hy, rx, ry, 30);
	const neck: P[] = [[cx - 5, hy + ry - 4], [cx + 5, hy + ry - 4], [cx + 5, sh - 3], [cx - 5, sh - 3]];

	// Arms: a sleeve from each shoulder to the hand. The child's dad holds her legs instead.
	const arms: [P, P][] = (f.child ? [[-15, 26], [15, 26]] : hands).map(([dx, dy], i) => {
		const side = i ? 1 : -1;
		const from: P = [cx + side * 15 * small, sh + 3];
		return [from, [cx + dx * small, Math.min(H - 8 + oy, sh + dy * small)]];
	});
	const arm = arms.map(([a, b]) => sleeve(a, b, 3.6));
	const fists = arms.map(([, b]) => ellipse(b[0], b[1], 3.8, 4, 12));

	paper.push(body, head, neck, ...arm, ...fists);
	dab(s, body, f.shirt);
	for (const a of arm) dab(s, a, f.shirt);
	dab(s, neck, f.skin);
	for (const fist of fists) dab(s, fist, f.skin);

	// The child on her dad's shoulders, arms up in a V when he stands.
	if (f.child) {
		const ky = hy - 30 - (lift - raise) * 0.4;
		const kidBody: P[] = [[cx - 9, ky + 9], [cx + 9, ky + 9], [cx + 11, hy - ry + 2], [cx - 11, hy - ry + 2]];
		const kidHead = ellipse(cx, ky, 8, 9, 24);
		const up = pose === 2 ? -22 : pose === 1 ? -12 : 6;
		const kidArms = [-1, 1].map((side) => sleeve([cx + side * 9, ky + 12], [cx + side * (pose ? 19 : 13), ky + 12 + up], 2.8));
		const kidHands = [-1, 1].map((side) => ellipse(cx + side * (pose ? 19 : 13), ky + 12 + up, 2.8, 3, 10));
		const legs = [-1, 1].map((side) => sleeve([cx + side * 7, hy - ry + 2], [cx + side * 16, hy + 6], 3));
		paper.push(kidBody, kidHead, ...kidArms, ...kidHands, ...legs);
		dab(s, kidBody, BLUE);
		for (const a of kidArms) dab(s, a, BLUE);
		for (const l of legs) dab(s, l, GREY);
		dab(s, kidHead, f.skin);
		for (const h of kidHands) dab(s, h, f.skin);
		const kidHair: P[] = [...arc(cx, ky - 1, 9, 10, 180, 360, 12), [cx + 9, ky + 2], [cx + 7, ky - 3], [cx - 7, ky - 3], [cx - 9, ky + 2]];
		dab(s, kidHair, HAIR.black);
		marks.push(
			onAccent(s, () => {
				loop(s, kidBody, 1.1);
				for (const a of kidArms) loop(s, a, 1);
				for (const h of kidHands) loop(s, h, 0.9);
				for (const l of legs) loop(s, l, 1);
				loop(s, kidHead, 1.2);
				loop(s, kidHair, 1);
				for (const side of [-1, 1]) dot(s, cx + side * 3, ky + 1, 1.1);
				draw(s, arc(cx, ky + 3, 3.5, 2.5, 20, 160, 6), 0.9);
				// Pigtails.
				for (const side of [-1, 1]) loop(s, ellipse(cx + side * 11, ky - 2, 2.6, 3.4, 10), 0.9);
			}),
		);
	}

	// Head and its hair or covering.
	if (f.hair === 'hijab') {
		const wrap: P[] = [...arc(cx, hy, rx + 4, ry + 4, 160, 380, 18), [cx + rx + 6, sh + 4], [cx - rx - 6, sh + 4]];
		paper.push(wrap);
		dab(s, wrap, f.hairTone);
	}
	dab(s, head, f.skin);

	const top = hy - ry;
	let hair: P[] = [];
	if (f.hair === 'afro') hair = ellipse(cx, hy - 7, rx + 7, ry + 3, 26).filter(([, y]) => y < hy - 2);
	if (f.hair === 'cap') hair = [[cx - rx - 2, hy - 3], [cx - rx, top + 1], [cx, top - 3], [cx + rx, top + 1], [cx + rx + 7, hy - 4], [cx + rx - 1, hy - 5], [cx - rx + 1, hy - 4]];
	if (f.hair === 'pony') hair = [[cx - rx - 1, hy + 2], [cx - rx, top + 3], [cx, top - 2], [cx + rx, top + 3], [cx + rx + 1, hy - 2], [cx + 3, top + 4], [cx - 6, hy - 6]];
	if (f.hair === 'braid' || f.hair === 'locs' || f.hair === 'bob' || f.hair === 'bun' || f.hair === 'curly' || f.hair === 'short')
		hair = [[cx - rx - 2, hy + (f.hair === 'bob' ? 8 : 0)], [cx - rx - 1, top + 2], [cx, top - 2], [cx + rx + 1, top + 2], [cx + rx + 2, hy + (f.hair === 'bob' ? 8 : 0)], [cx + rx - 2, hy - 3], [cx + 4, top + 5], [cx - rx + 2, hy - 3]];
	if (f.hair === 'bobble') hair = [[cx - rx - 2, hy - 2], [cx - rx, top + 1], [cx, top - 4], [cx + rx, top + 1], [cx + rx + 2, hy - 2]];
	if (hair.length) {
		paper.push(hair);
		dab(s, hair, f.hairTone);
	}
	const extras: P[][] = [];
	if (f.hair === 'pony') extras.push([[cx + rx - 1, top + 6], [cx + rx + 9, hy - 2], [cx + rx + 6, hy + 12], [cx + rx + 1, hy + 2]]);
	if (f.hair === 'braid') extras.push(...[0, 1, 2, 3].map((i) => ellipse(cx - rx - 3, hy + 2 + i * 6, 3.2, 3.6, 10)));
	if (f.hair === 'locs') for (const side of [-1, 1]) for (const i of [0, 1]) extras.push(sleeve([cx + side * (rx - 1 + i * 3), hy - 4], [cx + side * (rx + 2 + i * 3), hy + 14 - i * 3], 1.8));
	if (f.hair === 'bun') extras.push(ellipse(cx, top - 4, 6, 5, 14));
	if (f.hair === 'curly') for (const i of [-2, -1, 0, 1, 2]) extras.push(ellipse(cx + i * 5, top + 1 - (2 - Math.abs(i)) * 0.8, 3.6, 3.2, 10));
	if (f.hair === 'bobble') extras.push(ellipse(cx, top - 8, 5, 4.6, 14));
	for (const e of extras) {
		paper.push(e);
		dab(s, e, f.hairTone);
	}

	marks.push(
		onAccent(s, () => {
			loop(s, body, 1.3);
			for (const a of arm) loop(s, a, 1.1);
			for (const fist of fists) loop(s, fist, 0.9);
			draw(s, [[cx - 5, hy + ry - 3], [cx - 5, sh - 2]], 0.9);
			draw(s, [[cx + 5, hy + ry - 3], [cx + 5, sh - 2]], 0.9);
			draw(s, arc(cx, sh - 1, 7, 3, 10, 170, 8), 1);
			shade(s, [[cx + 8 * small, sh + 2], [cx + 19 * small, sh + 10], [cx + 19 * small, bottom - 2], [cx + 9, bottom - 2]], -0.9, 2.6);

			// A striped team scarf round the neck, or held up between the hands.
			if (f.scarf) {
				if (pose === 2) {
					const [l, r] = arms.map(([, b]) => b);
					if (l && r) {
						const band: P[] = [[l[0] + 2, l[1] - 3], [r[0] - 2, r[1] - 3], [r[0] - 2, r[1] + 4], [l[0] + 2, l[1] + 4]];
						dab(s, band, f.shirt === YELLOW ? BLUE : YELLOW);
						paper.push(band);
						for (let x = l[0] + 5; x < r[0] - 3; x += 4.5) draw(s, [[x, l[1] - 3], [x, l[1] + 4]], 0.8);
						loop(s, band, 1.1);
					}
				}
				const wrap: P[] = [[cx - 9, sh - 3], [cx + 9, sh - 3], [cx + 10, sh + 2], [cx - 10, sh + 2]];
				loop(s, wrap, 1.1);
				if (pose !== 2)
					for (const dx of [-6, 2]) {
						loop(s, [[cx + dx, sh + 2], [cx + dx + 4, sh + 2], [cx + dx + 4, sh + 20], [cx + dx, sh + 20]], 1);
						for (const y of [sh + 8, sh + 13]) draw(s, [[cx + dx + 0.6, y], [cx + dx + 3.4, y]], 0.8);
					}
			} else {
				draw(s, [[cx - 3, sh + 8], [cx + 3, sh + 8]], 0.8);
			}

			// The flag on its pole.
			if (f.flag && pose === 2) {
				const [, r] = arms.map(([, b]) => b);
				if (r) {
					const pole = sleeve([r[0], r[1] + 6], [r[0], r[1] - 13], 1.1);
					const cloth: P[] = [[r[0], r[1] - 12], [r[0] - 22, r[1] - 9], [r[0] - 21, r[1] + 1], [r[0], r[1] - 2]];
					dab(s, pole, GREY);
					dab(s, cloth, BLUE);
					paper.push(pole, cloth);
					loop(s, pole, 0.8);
					loop(s, cloth, 1.1);
					draw(s, [[r[0] - 21.5, r[1] - 4], [r[0], r[1] - 7]], 1.6);
				}
			}

			// Hair marks.
			if (hair.length) loop(s, hair, 1.1);
			for (const e of extras) loop(s, e, 0.9);
			if (f.hair === 'cap') draw(s, [[cx - rx + 2, hy - 5], [cx + rx + 6, hy - 5]], 1);
			if (f.hair === 'bobble') for (let x = cx - rx; x < cx + rx; x += 4) draw(s, [[x, hy - 6], [x + 1, top + 2]], 0.7);
			if (f.hair === 'afro') shade(s, hair, 0.5, 3.2);
			if (f.hair === 'hijab') draw(s, arc(cx, hy, rx + 4, ry + 4, 160, 380, 18), 1.2);
			if (f.hair === 'hijab') draw(s, [[cx - rx - 5, hy + 6], [cx - rx - 6, sh + 4]], 1.1);
			if (f.hair === 'hijab') draw(s, [[cx + rx + 5, hy + 6], [cx + rx + 6, sh + 4]], 1.1);

			// The face.
			loop(s, head, 1.4);
			const ey = hy - 1;
			for (const side of [-1, 1]) dot(s, cx + side * 4.2 * small, ey, 1.25);
			if (f.glasses) for (const side of [-1, 1]) loop(s, ellipse(cx + side * 4.4, ey, 3.4, 3, 12), 0.8);
			if (f.glasses) draw(s, [[cx - 1.2, ey - 0.6], [cx + 1.2, ey - 0.6]], 0.7);
			if (f.older) for (const side of [-1, 1]) draw(s, [[cx + side * 8, ey + 1], [cx + side * 9.5, ey + 3]], 0.6);
			if (f.paint) {
				draw(s, [[cx - 8, ey + 3], [cx - 4, ey + 3]], 1.2);
				draw(s, [[cx + 4, ey + 3], [cx + 8, ey + 3]], 1.2);
			}
			draw(s, [[cx, ey + 2], [cx - 1.4, ey + 5.5], [cx + 0.8, ey + 5.8]], 0.8);
			if (f.beard) {
				const edge = arc(cx, hy + 1, rx, ry + 2, 15, 165, 12);
				draw(s, edge, 1.1);
				shade(s, edge.concat([[cx + rx - 2, hy + 5], [cx - rx + 2, hy + 5]]), 1.35, 2);
			}
			// Mouths open wider as the fan stands.
			if (pose === 0) draw(s, arc(cx, hy + 5.5, 3.6, 2.4, 20, 160, 6), 1);
			else loop(s, ellipse(cx, hy + 7.5, pose === 2 ? 3 : 2.2, pose === 2 ? 2.8 : 1.8, 10), 0.9);
		}),
	);
}

// The sheet: three poses across, twelve fans down.
function fans(): string {
	const s = sheet(4101);
	const paper: P[][] = [];
	const marks: string[] = [];
	CROWD.forEach((f, row) => {
		for (const pose of [0, 1, 2]) fan(s, { ...f, seed: f.seed + pose }, pose, pose * W, row * H, paper, marks);
	});
	return finish(s, `0 0 ${W * 3} ${H * CROWD.length}`, paper, marks.join(''));
}

// The two tier walls, drawn over the fans' waists: 360 x 220, the stand's own size.
function walls(): string {
	const s = sheet(4201);
	const fronts: P[][] = [];
	for (const y of [WALL, H + WALL]) {
		const face = box(0, y, 360, y + 16);
		fronts.push(face);
		draw(s, [[0, y], [120, y + 0.4], [240, y - 0.3], [360, y]], 1.5);
		draw(s, [[0, y + 15], [180, y + 15.4], [360, y + 15]], 1.1);
		for (const x of [0, 60, 120, 180, 240, 300]) draw(s, [[x + 30, y + 3], [x + 30, y + 13]], 0.6);
		shade(s, box(0, y + 10, 360, y + 15), -0.9, 3);
	}
	// A blank blue band along the front of each tier, as tier fronts are painted.
	const bands = [WALL, H + WALL].map((y) => box(0, y + 4, 360, y + 9));
	for (const b of bands) dab(s, b, BLUE);
	const ink = bands.map((b) => onAccent(s, () => loop(s, b, 0.8))).join('');
	return finish(s, '0 0 360 220', fronts, ink);
}

// The concrete behind the fans: tier steps and a few empty seats.
function steps(): string {
	const s = sheet(4301);
	for (const y of [0, H]) {
		for (const dy of [30, 62]) draw(s, [[0, y + dy], [120, y + dy + 0.3], [240, y + dy - 0.3], [360, y + dy]], 0.8);
		shade(s, box(0, y + 62, 360, y + 66), -0.9, 3.4);
	}
	return finish(s, '0 0 360 220', []);
}

// The roof's edge with two banks of floodlights, 360 x 46.
function roof(): string {
	const s = sheet(4401);
	const beam = box(0, 4, 360, 16);
	const lights: P[][] = [];
	draw(s, [[0, 4], [360, 4]], 1.6);
	draw(s, [[0, 16], [360, 16.4]], 1.4);
	for (let x = 0; x < 360; x += 24) draw(s, [[x, 16], [x + 12, 4], [x + 24, 16]], 0.8);
	for (const x of [70, 290]) {
		draw(s, [[x, 16], [x, 22]], 1.2);
		const frame = roundRect(x - 26, 22, x + 26, 42, 3);
		loop(s, frame, 1.4);
		for (const [dx, dy] of [[-17, 28], [-6, 28], [6, 28], [17, 28], [-17, 37], [-6, 37], [6, 37], [17, 37]] as P[]) {
			const lamp = ellipse(x + dx, dy, 4, 3.4, 12);
			lights.push(lamp);
			dab(s, lamp, YELLOW);
		}
	}
	const ink = onAccent(s, () => {
		for (const lamp of lights) loop(s, lamp, 0.8);
	});
	shade(s, box(0, 6, 360, 14), -0.9, 4);
	return finish(s, '0 0 360 46', [beam], ink);
}

// The pitch side: a blank board along the touchline and mown grass, 360 x 50.
function pitch(): string {
	const s = sheet(4501);
	const board = box(0, 2, 360, 18);
	const grass = box(0, 20, 360, 50);
	dab(s, grass, GREEN);
	const ink = onAccent(s, () => {
		for (let x = 0; x < 360; x += 60) shade(s, box(x, 21, x + 30, 49), -0.4, 5);
		draw(s, [[0, 38], [360, 38.4]], 1.2);
		draw(s, [[300, 38], [300, 20]], 1);
		loop(s, [[300, 20], [312, 23], [300, 27]], 0.9);
	});
	draw(s, [[0, 2], [360, 2]], 1.4);
	draw(s, [[0, 18], [360, 18.4]], 1.4);
	for (const x of [90, 180, 270]) draw(s, [[x, 2], [x, 18]], 1);
	for (const x of [20, 110, 200, 290]) draw(s, [[x, 10], [x + 50, 10]], 0.7);
	return finish(s, '0 0 360 50', [board], ink);
}

write('el-wave-fans', fans());
write('el-wave-walls', walls());
write('el-wave-steps', steps());
write('el-wave-roof', roof());
write('el-wave-pitch', pitch());
