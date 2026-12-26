// The boombox for Shared "stays while the user moves between pages": the street, the park and the party, the boombox's body, handle, keys, reel hubs, the signpost's arm, and who dances at each place in four poses.
// Run from website/: node --experimental-strip-types scripts/example-art/spages4-boombox.ts
import { PINK, arc, dab, dot, draw, loop, shade, sheet, write } from './kit.ts';
import { pathOf } from '../../components/figures/ink/ink.ts';
import type { Sheet } from './kit.ts';
import type { P } from '../../components/figures/ink/ink.ts';
import { ellipse, roundRect } from '../../components/figures/ink/desk.ts';
import { finish, onAccent } from './computed-name-kit.ts';

const BODY = '#c3c9d6';
const GRILLE = '#9aa3b5';
const WINDOW = '#dcefee';

const SIGN = '#a9cdea';


const LEAF = '#a8d58e';

const box = (x0: number, y0: number, x1: number, y1: number): P[] => [[x0, y0], [x1, y0], [x1, y1], [x0, y1]];
const at = (pts: P[], dx: number, dy = 0): P[] => pts.map(([x, y]) => [x + dx, y + dy] as P);

// A place is 200 x 120; the ground is at y 112 and the thing that marks the place stands at its right.
const GROUND = 112;

function ground(s: Sheet, x: number) {
	draw(s, [[x + 2, GROUND], [x + 198, GROUND]], 1.5);
	shade(s, box(x + 4, GROUND + 2, x + 196, GROUND + 7), -0.9, 3.4);
}

// Where the boombox is carried next: a post with a name board on top; the arm is the button, drawn on its own.
function signpost(s: Sheet, x: number): string {
	const board = box(x + 167, 16, x + 197, 31);
	draw(s, [[x + 182, 31], [x + 182, GROUND]], 2);
	draw(s, [[x + 185, 31], [x + 185, GROUND]], 1.2);
	return onAccent(s, () => {
		dab(s, board, '#f4f1ea');
		loop(s, board, 1.5);
	});
}

function street(s: Sheet, x: number): string {
	const hydrant: P[] = [[x + 159, GROUND], [x + 159, 98], [x + 157, 98], [x + 157, 94], [x + 159, 94], [x + 160, 90], [x + 166, 90], [x + 167, 94], [x + 169, 94], [x + 169, 98], [x + 167, 98], [x + 167, GROUND]];
	draw(s, [[x + 2, GROUND + 9], [x + 198, GROUND + 9]], 1);
	return signpost(s, x) + onAccent(s, () => {
		dab(s, hydrant, '#ffd84d');
		loop(s, hydrant, 1.3);
		dot(s, x + 163, 95, 1.2);
	});
}

function park(s: Sheet, x: number): string {
	for (const gx of [14, 40, 70, 120, 150, 172]) draw(s, [[x + gx, GROUND], [x + gx + 2, GROUND - 5], [x + gx + 3, GROUND], [x + gx + 5, GROUND - 4]], 1);
	const bush = [...arc(x + 163, 104, 9, 9, 180, 360, 14), [x + 172, GROUND], [x + 154, GROUND]] as P[];
	return signpost(s, x) + onAccent(s, () => {
		dab(s, bush, LEAF);
		loop(s, bush, 1.3);
	});
}

function party(s: Sheet, x: number): string {
	const banner = box(x + 118, 13, x + 190, 26);
	const flags: P[][] = [];
	for (let k = 0; k < 9; k++) {
		const fx = x + 104 + k * 10.5;
		const fy = 2 + Math.sin((k / 8) * Math.PI) * 4;
		flags.push([[fx, fy], [fx + 8, fy + 0.6], [fx + 4, fy + 8]]);
	}
	draw(s, [[x + 102, 2], [x + 150, 6], [x + 199, 2]], 1);
	return onAccent(s, () => {
		flags.forEach((flag, k) => {
			dab(s, flag, ['#ffd84d', SIGN, LEAF][k % 3]!);
			loop(s, flag, 1);
		});
		dab(s, banner, '#f4f1ea');
		loop(s, banner, 1.5);
	});
}

function places(): string {
	const s = sheet(4101);
	let marks = '';
	for (const [i, thing] of [street, park, party].entries()) {
		ground(s, i * 200);
		marks += thing(s, i * 200);
	}
	return finish(s, '0 0 600 120', [], marks);
}

// The handle is a grip bar on two posts, 64 x 22, standing on the body's top.
function handle(): string {
	const s = sheet(4301);
	const marks = onAccent(s, () => {
		dab(s, HANDLE, PINK);
		loop(s, HANDLE, 1.6);
		for (const gx of [24, 30, 36, 42]) draw(s, [[gx, 3], [gx, 8]], 0.8);
	});
	return finish(s, '0 0 64 23', [HANDLE], marks);
}

const HANDLE: P[] = [
	[6, 22], [6, 10], [10, 4], [18, 2], [46, 2], [54, 4], [58, 10], [58, 22],
	[52, 22], [52, 12], [49, 9], [15, 9], [12, 12], [12, 22],
];

// The body is 108 x 58: two speakers, the cassette door with its window, and the counter's window under it.
function body(): string {
	const s = sheet(4201);
	const shell = roundRect(1, 1, 107, 57, 7);
	const door = roundRect(35, 7, 73, 40, 2);
	const cassette = roundRect(38, 10, 70, 37, 2);
	const window = roundRect(40, 18, 68, 33, 3);
	const counter = roundRect(42, 43, 66, 54, 2);
	const marks = onAccent(s, () => {
		dab(s, shell, BODY);
		for (const cx of [20, 88]) dab(s, ellipse(cx, 31, 15, 15, 32), GRILLE);
		dab(s, cassette, '#f4f1ea');
		dab(s, window, WINDOW);
		dab(s, counter, '#fbf7ee');
		loop(s, shell, 1.8);
		for (const cx of [20, 88]) {
			loop(s, ellipse(cx, 31, 15, 15, 36), 1.5);
			loop(s, ellipse(cx, 31, 10.5, 10.5, 30), 1.1);
			loop(s, ellipse(cx, 31, 3.6, 3.6, 14), 1.1);
			for (let k = 0; k < 12; k++) {
				const a = (k / 12) * Math.PI * 2;
				dot(s, cx + Math.cos(a) * 12.8, 31 + Math.sin(a) * 12.8, 0.55);
			}
			shade(s, arc(cx, 31, 10.5, 10.5, 20, 160, 10), -0.9, 2.2);
		}
		loop(s, door, 1.4);
		loop(s, cassette, 1.2);
		draw(s, [[41, 15], [67, 15]], 0.8);
		loop(s, window, 1.1);
		loop(s, counter, 1.3);
		shade(s, box(2, 50, 106, 56), -0.9, 2.6);
		for (const lx of [8, 100]) draw(s, [[lx, 57], [lx, 58.5]], 1.4);
	});
	return finish(s, '0 0 108 59', [shell], marks);
}

// A key is 16 x 12; play carries a triangle, stop a square.
function key(kind: 'play' | 'stop'): string {
	const s = sheet(kind === 'play' ? 4401 : 4402);
	const cap = roundRect(1, 1, 15, 14, 2);
	const marks = onAccent(s, () => {
		// A loose wash spills past a key this small.
		if (kind === 'play') s.wash += `<path fill="#fbf7ee" d="${pathOf(roundRect(1.7, 1.9, 14.3, 13.3, 1.4), true)}"/>`;
		else dab(s, cap, BODY);
		loop(s, cap, 1.1);
		const mark: P[] = kind === 'play' ? [[5.5, 3.5], [11.5, 6.5], [5.5, 9.5]] : box(5.5, 4, 10.5, 9);
		s.ink += pathOf(mark, true);
		shade(s, box(2, 11.5, 14, 14), -0.9, 1.6);
	});
	return finish(s, '0 0 16 15', kind === 'play' ? [] : [cap], marks);
}

// The signpost's arm is 36 x 13, a board with its point to the right.
function arm(colour: string): string {
	const s = sheet(4801);
	const board: P[] = [[1, 2], [28, 2], [35, 6.5], [28, 11], [1, 11]];
	const marks = onAccent(s, () => {
		dab(s, board, colour);
		loop(s, board, 1.4);
	});
	return finish(s, '0 0 36 13', [board], marks);
}

// A reel hub is 12 x 12 with six teeth.
function hub(): string {
	const s = sheet(4501);
	const ring = ellipse(6, 6, 5.2, 5.2, 24);
	const marks = onAccent(s, () => {
		dab(s, ring, '#fbf7ee');
		loop(s, ring, 1.1);
		for (let k = 0; k < 6; k++) {
			const a = (k / 6) * Math.PI * 2;
			draw(s, [[6 + Math.cos(a) * 2, 6 + Math.sin(a) * 2], [6 + Math.cos(a) * 4.4, 6 + Math.sin(a) * 4.4]], 1.1);
		}
		dot(s, 6, 6, 0.9);
	});
	return finish(s, '0 0 12 12', [ring], marks);
}

// A frame is 88 x 100, feet on y 96: the detective on the street, the harbour statue in the park and two guests at the party, each in four poses from standing stiff to dancing flat out.
const DW = 88;
const DH = 100;
const DROP = 15;

type Arm = P[];
interface Pose {
	tilt: number;
	drop: number;
	arms: [Arm, Arm];
	legs: [P[], P[]];
	face: 'still' | 'half' | 'smile' | 'grin' | 'joy';
}

const STAND: [P[], P[]] = [[[18, 50], [18, 66], [17, 81]], [[26, 50], [26, 66], [27, 81]]];
const TAP: [P[], P[]] = [[[18, 50], [18, 66], [17, 81]], [[26, 50], [29, 65], [30, 78]]];
const BEND: [P[], P[]] = [[[18, 52], [13, 66], [15, 81]], [[26, 52], [31, 66], [29, 81]]];
const KICK: [P[], P[]] = [[[18, 50], [16, 68], [6, 78]], [[26, 50], [27, 66], [27, 81]]];
const HIP: Arm = [[15, 25], [8, 35], [15, 45]];
const SWING: Arm = [[29, 25], [33, 37], [35, 48]];
const BENT: [Arm, Arm] = [[[15, 26], [5, 34], [10, 26]], [[29, 26], [39, 34], [34, 26]]];
const UP: [Arm, Arm] = [[[15, 25], [8, 14], [6, 4]], [[29, 25], [36, 14], [38, 4]]];

interface Figure {
	skin: string;
	cloth: string;
	sleeve: string;
	legs?: string;
	hem: number;
	poses: Pose[];
	dress(s: Sheet, H: (pts: P[]) => P[], X: (pts: P[]) => P[], pose: Pose): void;
	hold?(s: Sheet, X: (pts: P[]) => P[], hands: P[], pose: Pose): void;
}

const tip = (arm: Arm): P => arm[arm.length - 1]!;

// Two party guests, standing about with folded arms until the music arrives.
const BORED: [Arm, Arm] = [[[15, 25], [12, 36], [26, 36]], [[29, 25], [32, 36], [18, 37]]];
const guest = (skin: string, cloth: string, legs: string, hair: (s: Sheet, H: (pts: P[]) => P[]) => void): Figure => ({
	skin,
	cloth,
	sleeve: cloth,
	legs,
	hem: 50,
	poses: [
		{ tilt: 0, drop: 0, face: 'still', legs: STAND, arms: BORED },
		{ tilt: 8, drop: 0, face: 'smile', legs: TAP, arms: [HIP, SWING] },
		{ tilt: -7, drop: 2, face: 'grin', legs: BEND, arms: BENT },
		{ tilt: 0, drop: 0, face: 'joy', legs: KICK, arms: UP },
	],
	dress: (s, H) => hair(s, H),
});
const GUESTS = [
	guest('#9c6a48', '#ffd84d', '#a9cdea', (s, H) => {
		for (let k = 0; k < 7; k++) loop(s, H(ellipse(22 + Math.cos(Math.PI + (k / 6) * Math.PI) * 8.5, 10 + Math.sin(Math.PI + (k / 6) * Math.PI) * 8.5, 3, 2.8, 10)), 0.9);
	}),
	guest('#e9c4a0', '#c9b6e4', '#9aa3b5', (s, H) => {
		draw(s, H([[14, 9], [18, 4.5], [26, 4.5], [30, 9]]), 1.3);
		loop(s, H(ellipse(18.6, 13, 2.8, 2.5, 12)), 0.8);
		loop(s, H(ellipse(25.4, 13, 2.8, 2.5, 12)), 0.8);
	}),
];

// The harbour statue: one green patina all over, a crown of rays, a long robe, the torch and the tablet.
const STATUE: Figure = {
	skin: '#a8d5c2',
	cloth: '#a8d5c2',
	sleeve: '#a8d5c2',
	hem: 80,
	poses: [
		{ tilt: 0, drop: 0, face: 'still', legs: STAND, arms: [[[15, 25], [12, 14], [12, 3]], [[29, 25], [33, 36], [27, 38]]] },
		{ tilt: 8, drop: 0, face: 'smile', legs: TAP, arms: [[[15, 25], [9, 15], [6, 6]], [[29, 25], [36, 35], [30, 44]]] },
		{ tilt: -7, drop: 2, face: 'grin', legs: BEND, arms: [[[15, 26], [5, 20], [2, 12]], BENT[1]] },
		{ tilt: 0, drop: 0, face: 'joy', legs: KICK, arms: UP },
	],
	dress(s, H, X) {
		for (let k = 0; k < 7; k++) {
			const a = Math.PI + (k / 6) * Math.PI;
			const side = (d: number): P => [22 + Math.cos(a + d) * 8, 8 + Math.sin(a + d) * 6];
			const ray: P[] = [side(-0.12), [22 + Math.cos(a) * 14, 8 + Math.sin(a) * 12], side(0.12)];
			dab(s, H(ray), '#a8d5c2');
			loop(s, H(ray), 0.8);
		}
		draw(s, H(arc(22, 9, 8.6, 3, 180, 360, 10)), 1);
		for (const fx of [18, 22, 26]) draw(s, X([[fx, 54], [fx - 1, 78]]), 0.7);
	},
	hold(s, X, hands) {
		const [hx, hy] = hands[0]!;
		const flame: P[] = [[hx - 2.5, hy - 7], [hx - 1.5, hy - 11], [hx, hy - 14], [hx + 1.5, hy - 11], [hx + 2.5, hy - 7]];
		dab(s, X(flame), '#ffd84d');
		loop(s, X(flame), 0.9);
		const handle: P[] = [[hx - 2, hy - 7], [hx + 2, hy - 7], [hx + 1, hy + 1], [hx - 1, hy + 1]];
		dab(s, X(handle), '#a8d5c2');
		loop(s, X(handle), 1);
		const [tx, ty] = hands[1]!;
		const lean = tx > 33 ? tx - 33 : 0;
		const tablet: P[] = [[tx + 1 - lean, ty - 8], [tx + 6 - lean, ty - 7], [tx + 5 - lean, ty + 3], [tx - lean, ty + 2]];
		dab(s, X(tablet), '#a8d5c2');
		loop(s, X(tablet), 1);
	},
};

// The Victorian detective: deerstalker, caped coat, pipe and magnifying glass.
const DETECTIVE: Figure = {
	skin: '#f0d2a8',
	cloth: '#c9b08a',
	sleeve: '#c9b08a',
	hem: 72,
	poses: [
		{ tilt: 0, drop: 0, face: 'still', legs: STAND, arms: [[[15, 25], [11, 37], [16, 33]], [[29, 25], [32, 38], [32, 50]]] },
		{ tilt: 8, drop: 0, face: 'smile', legs: TAP, arms: [[[15, 25], [9, 34], [10, 24]], SWING] },
		{ tilt: -7, drop: 2, face: 'grin', legs: BEND, arms: BENT },
		{ tilt: 0, drop: 0, face: 'joy', legs: KICK, arms: UP },
	],
	dress(s, H, X, pose) {
		const cape: P[] = [[14, 23], [30, 23], [35, 40], [9, 40]];
		dab(s, X(cape), '#b49a74');
		loop(s, X(cape), 1.2);
		const hat: P[] = [[5, 12.5], [12, 10], ...arc(22, 9, 9.5, 8, 190, 350, 14), [32, 10], [39, 12.5], [31, 13], [13, 13]];
		dab(s, H(hat), '#c9b08a');
		loop(s, H(hat), 1.1);
		for (const hx of [17, 22, 27]) draw(s, H([[hx, 2.5], [hx, 11.5]]), 0.6);
		loop(s, H(ellipse(19.5, 1.2, 2.2, 1.3, 10)), 0.8);
		loop(s, H(ellipse(24.5, 1.2, 2.2, 1.3, 10)), 0.8);
		if (pose.face !== 'joy') {
			const pipe: P[] = [[24, 17.5], [29, 19], [29, 17], [32, 17], [32, 21.5], [29, 21.5], [29, 20.5], [24, 19]];
			dab(s, H(pipe), '#8a6a4a');
			loop(s, H(pipe), 0.8);
		}
	},
	hold(s, X, hands) {
		const [hx, hy] = hands[0]!;
		const glass = ellipse(hx - 1.5, hy - 8, 5.4, 5.4, 20);
		dab(s, X(glass), '#dcefee');
		loop(s, X(glass), 1);
		const grip: P[] = [[hx - 0.9, hy - 2.8], [hx + 0.9, hy - 2.8], [hx + 1.3, hy + 2.5], [hx - 0.5, hy + 2.5]];
		dab(s, X(grip), '#8a6a4a');
		loop(s, X(grip), 0.8);
	},
};


/** An outline around a bent limb, `w` wide, with rounded ends. */
function limb(points: P[], w: number): P[] {
	const left: P[] = [];
	const right: P[] = [];
	for (let i = 0; i < points.length; i++) {
		const [px, py] = points[Math.max(0, i - 1)]!;
		const [nx, ny] = points[Math.min(points.length - 1, i + 1)]!;
		const len = Math.hypot(nx - px, ny - py) || 1;
		const ox = (-(ny - py) / len) * (w / 2);
		const oy = ((nx - px) / len) * (w / 2);
		left.push([points[i]![0] + ox, points[i]![1] + oy]);
		right.push([points[i]![0] - ox, points[i]![1] - oy]);
	}
	return [...left, ...right.reverse()];
}

function rotate(pts: P[], [cx, cy]: P, degrees: number): P[] {
	const a = (degrees * Math.PI) / 180;
	const c = Math.cos(a);
	const n = Math.sin(a);
	return pts.map(([x, y]) => [cx + (x - cx) * c - (y - cy) * n, cy + (x - cx) * n + (y - cy) * c] as P);
}

/** The part of a leg that shows under the hem. */
function below(leg: P[], hem: number): P[] {
	const out: P[] = [];
	for (let i = 0; i < leg.length; i++) {
		const [x, y] = leg[i]!;
		const prev = leg[i - 1];
		if (prev && (prev[1] < hem) !== (y < hem)) {
			const k = (hem - prev[1]) / (y - prev[1]);
			out.push([prev[0] + (x - prev[0]) * k, hem]);
		}
		if (y >= hem) out.push([x, y]);
	}
	return out.length > 1 ? out : [tip(leg), tip(leg)];
}

function dancer(s: Sheet, paper: P[][], who: Figure, pose: Pose, x: number): string {
	const X = (pts: P[]) => at(pts, x, pose.drop + DROP);
	const H = (pts: P[]) => X(rotate(pts, [22, 22], pose.tilt));
	const legs = pose.legs.map((leg) => limb(below(leg, who.hem - 2), 6));
	const arms = pose.arms.map((arm) => limb(arm, 5));
	const robe: P[] = [[14, 24], [30, 24], [30, 46], [33, who.hem], [11, who.hem], [14, 46]];
	const head = ellipse(22, 13, 8, 9, 30);
	const feet = pose.legs.map((leg) => {
		const [fx, fy] = tip(leg);
		return ellipse(fx + (fx < 22 ? -1.5 : 1.5), fy + 0.5, 4.5, 2.4, 14);
	});
	const hands = pose.arms.map((arm) => ellipse(tip(arm)[0], tip(arm)[1], 2.9, 2.9, 12));
	paper.push(...legs.map(X), ...feet.map(X), X(robe), ...arms.map(X), ...hands.map(X), H(head));
	return onAccent(s, () => {
		for (const leg of legs) {
			dab(s, X(leg), who.legs ?? (who === STATUE ? who.skin : '#6f6a62'));
			loop(s, X(leg), 1.2);
		}
		for (const foot of feet) {
			dab(s, X(foot), who === STATUE ? who.skin : '#6f6a62');
			loop(s, X(foot), 1.1);
		}
		dab(s, X(robe), who.cloth);
		loop(s, X(robe), 1.4);
		for (const arm of arms) {
			dab(s, X(arm), who.sleeve);
			loop(s, X(arm), 1.2);
		}
		for (const hand of hands) {
			dab(s, X(hand), who.skin);
			loop(s, X(hand), 1);
		}
		dab(s, H(head), who.skin);
		loop(s, H(head), 1.4);
		who.dress(s, H, X, pose);
		for (const side of [-1, 1]) {
			if (pose.face === 'joy') draw(s, H(arc(22 + side * 3.4, 13.6, 1.8, 1.3, 200, 340, 6)), 0.9);
			else {
				const [ex, ey] = H([[22 + side * 3.4, 13]])[0]!;
				dot(s, ex, ey, 1);
			}
		}
		if (pose.face === 'still') draw(s, H([[19.5, 18], [24.5, 18]]), 1);
		if (pose.face === 'half') draw(s, H([[19, 17.6], [22, 18.2], [25, 17.2]]), 0.9);
		if (pose.face === 'smile') draw(s, H(arc(22, 16.5, 3.4, 2.2, 20, 160, 8)), 1);
		if (pose.face === 'grin') {
			draw(s, H(arc(22, 16, 4, 3, 10, 170, 8)), 1);
			draw(s, H([[18.2, 16.6], [25.8, 16.6]]), 0.7);
		}
		if (pose.face === 'joy') {
			const mouth = arc(22, 16.2, 3.4, 3.4, 0, 180, 10);
			dab(s, H(mouth), '#e98a8a');
			loop(s, H(mouth), 1);
		}
		who.hold?.(s, X, pose.arms.map(tip), pose);
	});
}

function dancers(): string {
	const s = sheet(4701);
	const paper: P[][] = [];
	let marks = '';
	const rows: [Figure, number][][] = [[[DETECTIVE, 8]], [[STATUE, 8]], [[GUESTS[0]!, 8], [GUESTS[1]!, 46]]];
	rows.forEach((row, r) => {
		for (let i = 0; i < 4; i++) for (const [who, dx] of row) marks += dancer(s, paper, who, who.poses[i]!, (r * 4 + i) * DW + dx);
	});
	return finish(s, `0 0 ${DW * 12} ${DH}`, paper, marks);
}

write('spages4-places', places());
write('spages4-body', body());
write('spages4-handle', handle());
write('spages4-play', key('play'));
write('spages4-arm', arm('#d9b68a'));
write('spages4-stop', key('stop'));
write('spages4-hub', hub());
write('spages4-dancers', dancers());
