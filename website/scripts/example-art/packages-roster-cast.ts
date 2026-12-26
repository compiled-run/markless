// The twelve Markless packages as ink characters for the Packages page's roster, one 120 x 120 portrait each, standing on a ground line at y 108.
import { YELLOW, arc, dab, dot, draw, loop, shade, sheet, write } from './kit.ts';
import type { Sheet } from './kit.ts';
import { resample } from '../../components/figures/ink/ink.ts';
import type { P } from '../../components/figures/ink/ink.ts';
import { ellipse, roundRect } from '../../components/figures/ink/desk.ts';
import { BLUE, GREEN, RED, box, finish, onAccent } from './computed-chain-kit.ts';

const LILAC = '#c4b1e4';
const KRAFT = '#dcb88c';
const VIEW = '0 0 120 120';
const GROUND = 108;

const turn = (pts: P[], cx: number, cy: number, deg: number): P[] => {
	const a = (deg * Math.PI) / 180;
	const [c, n] = [Math.cos(a), Math.sin(a)];
	return pts.map(([x, y]) => [cx + (x - cx) * c - (y - cy) * n, cy + (x - cx) * n + (y - cy) * c] as P);
};
/** Rounds a closed polygon's corners. */
const soft = (pts: P[], rounds = 2): P[] => {
	let out = pts;
	for (let r = 0; r < rounds; r++)
		out = out.flatMap((a, i) => {
			const b = out[(i + 1) % out.length]!;
			return [[a[0] * 0.75 + b[0] * 0.25, a[1] * 0.75 + b[1] * 0.25], [a[0] * 0.25 + b[0] * 0.75, a[1] * 0.25 + b[1] * 0.75]] as P[];
		});
	return out;
};
/** A furry edge: the outline pushed out in small bumps. */
const fluff = (pts: P[], step: number, amp: number): P[] => {
	const even = resample(pts, step, true);
	const cx = even.reduce((t, p) => t + p[0], 0) / even.length;
	const cy = even.reduce((t, p) => t + p[1], 0) / even.length;
	return soft(even.flatMap((a, i) => {
		const b = even[(i + 1) % even.length]!;
		const [mx, my] = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
		const len = Math.hypot(mx - cx, my - cy) || 1;
		return [a, [mx + ((mx - cx) / len) * amp, my + ((my - cy) / len) * amp]] as P[];
	}), 1);
};
const oval = (cx: number, cy: number, rx: number, ry: number, deg = 0, steps = 32) => turn(ellipse(cx, cy, rx, ry, steps), cx, cy, deg);

interface Cast {
	s: Sheet;
	paper: P[][];
	marks: string;
}
const cast = (seed: number): Cast => ({ s: sheet(seed), paper: [], marks: '' });
/** A solid shape: paper under it, its outline in ink. */
const solid = (c: Cast, pts: P[], w = 1.5) => {
	c.paper.push(pts);
	loop(c.s, pts, w);
};
/** A pastel-washed shape whose own marks stay dark ink in both themes. */
const tinted = (c: Cast, pts: P[], colour: string, inner: () => void = () => {}, w = 1.5) => {
	c.paper.push(pts);
	dab(c.s, pts, colour);
	c.marks += onAccent(c.s, () => {
		loop(c.s, pts, w);
		inner();
	});
};
const ground = (c: Cast, x0: number, x1: number) => {
	draw(c.s, [[x0, GROUND], [x1, GROUND + 0.4]], 1.3);
	shade(c.s, box(x0 + 6, GROUND + 1.5, x1 - 6, GROUND + 5), 0.5, 3);
};
const eyes = (c: Cast, x0: number, x1: number, y: number, r = 1.8) => {
	dot(c.s, x0, y, r);
	dot(c.s, x1, y, r);
};
const done = (name: string, c: Cast) => write(`packages-roster-${name}`, finish(c.s, VIEW, c.paper, c.marks));

// core: the Markless mug, flexing.
function core() {
	const c = cast(7101);
	ground(c, 20, 100);
	for (const x of [48, 72]) {
		draw(c.s, [[x, 98], [x - 1, GROUND - 3]], 1.6);
		solid(c, oval(x + (x < 60 ? -3 : 3), GROUND - 2.5, 6, 3));
	}
	solid(c, oval(88, 70, 11, 14), 1.6);
	c.paper.push(oval(88, 70, 5.5, 8.5));
	loop(c.s, oval(88, 70, 5.5, 8.5), 1.2);
	tinted(c, roundRect(36, 42, 84, 100, 8), BLUE, () => {
		shade(c.s, [[72, 46], [83, 46], [83, 98], [72, 98]], -0.9, 2.4);
		eyes(c, 52, 66, 64, 2);
		draw(c.s, arc(59, 72, 8, 6, 20, 160, 10), 1.4);
		draw(c.s, arc(48, 71, 3, 2, 200, 340, 6), 0.8);
		draw(c.s, arc(70, 71, 3, 2, 200, 340, 6), 0.8);
	});
	loop(c.s, oval(60, 42, 24, 5), 1.4);
	dab(c.s, oval(60, 42, 21, 3.6), KRAFT);
	// The flexing arm and the other on the hip.
	draw(c.s, [[37, 66], [24, 64], [18, 52], [20, 42]], 2);
	draw(c.s, arc(25, 57, 6, 5, 200, 330, 6), 1);
	solid(c, oval(20, 38, 4.5, 5));
	draw(c.s, [[37, 82], [28, 84], [34, 92], [38, 90]], 1.8);
	for (const [x, lean] of [[50, -1], [60, 1], [70, -1]] as const)
		draw(c.s, [[x, 34], [x + lean * 3, 28], [x, 22], [x + lean * 3, 16], [x, 10]], 1.1);
	done('core', c);
}

// router: a mole in a miner's lamp, out of its hole by a signpost.
function router() {
	const c = cast(7201);
	ground(c, 6, 114);
	draw(c.s, [[92, GROUND], [93, 30]], 2.2);
	draw(c.s, [[96, GROUND], [97, 30]], 1.4);
	solid(c, [[80, 34], [110, 33], [117, 39], [110, 45], [80, 45]]);
	draw(c.s, [[96, 42], [100, 36]], 1.6);
	solid(c, [[106, 50], [78, 50], [71, 56], [78, 62], [106, 62]]);
	draw(c.s, [[82, 59], [86, 53]], 1.6);
	draw(c.s, [[89, 56], [101, 56]], 1);
	// The mound and the mole coming up out of it.
	const mound: P[] = [[10, GROUND], [18, 94], [34, 86], [54, 84], [72, 90], [82, 100], [86, GROUND]];
	tinted(c, mound, KRAFT, () => {
		for (const [x, y] of [[24, 100], [40, 96], [62, 98], [74, 103], [32, 104]] as P[]) loop(c.s, oval(x, y, 2.2, 1.6), 0.8);
	});
	solid(c, soft([[20, 94], [20, 64], [30, 44], [48, 36], [66, 44], [76, 64], [76, 94]]), 1.6);
	shade(c.s, [[62, 48], [72, 64], [72, 88], [64, 88]], -0.9, 2.2);
	solid(c, oval(48, 64, 11, 7.5), 1.3);
	tinted(c, soft([[40, 66], [48, 62], [56, 66], [54, 74], [42, 74]]), RED, () => {
		dot(c.s, 45.5, 69, 1.1);
		dot(c.s, 50.5, 69, 1.1);
	}, 1.2);
	draw(c.s, [[37, 55], [41, 54]], 1.4);
	draw(c.s, [[55, 54], [59, 55]], 1.4);
	draw(c.s, arc(48, 77, 4, 2.5, 20, 160, 6), 1);
	for (const side of [-1, 1]) for (const lift of [0, 3, 6]) draw(c.s, [[48 + side * 8, 69 + lift * 0.5], [48 + side * 18, 66 + lift]], 0.6);
	// Big digging paws on the mound's lip.
	for (const x of [30, 64]) {
		solid(c, oval(x, 88, 8, 5));
		for (const d of [-4, 0, 4]) draw(c.s, [[x + d, 92], [x + d + 0.5, 96]], 1.1);
	}
	// The miner's helmet and its lamp.
	tinted(c, [...arc(48, 44, 17, 12, 180, 360, 14), [66, 46], [30, 46]], YELLOW, () => draw(c.s, [[31, 45], [65, 45]], 1.2));
	solid(c, oval(48, 33, 4.5, 4));
	for (const a of [-60, -90, -120]) {
		const r = (a * Math.PI) / 180;
		draw(c.s, [[48 + Math.cos(r) * 7, 33 + Math.sin(r) * 7], [48 + Math.cos(r) * 13, 33 + Math.sin(r) * 13]], 0.9);
	}
	done('router', c);
}

// create-markless: a stork flying in with a new app in a bundle.
function create() {
	const c = cast(7301);
	for (const [x, y] of [[18, 96], [92, 104]] as P[]) draw(c.s, [...arc(x, y, 8, 4, 180, 360, 8), ...arc(x + 10, y - 1, 6, 5, 180, 360, 8), [x + 16, y + 1], [x - 8, y + 1]], 1);
	// The far wing, raised behind.
	const far: P[] = [[52, 42], [58, 16], [70, 4], [74, 14], [70, 30], [64, 44]];
	solid(c, far, 1.3);
	shade(c.s, [[60, 12], [70, 4], [74, 14], [66, 22]], 1.2, 1.4);
	// Legs trailing.
	draw(c.s, [[34, 54], [16, 60], [6, 62]], 1.4);
	draw(c.s, [[36, 57], [18, 64], [8, 67]], 1.4);
	// The body and the near wing.
	solid(c, oval(48, 50, 20, 10, -8), 1.6);
	const near: P[] = [[40, 46], [30, 30], [18, 24], [26, 40], [22, 44], [36, 54]];
	solid(c, near, 1.3);
	shade(c.s, [[18, 24], [30, 30], [27, 36], [20, 30]], 1.2, 1.3);
	draw(c.s, [[28, 32], [34, 44]], 0.8);
	// Neck, head and the beak holding the knot.
	draw(c.s, [[64, 44], [74, 36], [82, 32]], 1.5);
	draw(c.s, [[66, 50], [76, 42], [84, 39]], 1.5);
	solid(c, oval(84, 34, 7, 6), 1.4);
	dot(c.s, 86, 32, 1.4);
	tinted(c, [[89, 32], [108, 40], [89, 38]], RED, () => draw(c.s, [[90, 35], [106, 40]], 0.7), 1.2);
	draw(c.s, [[104, 40], [103, 52]], 1.1);
	draw(c.s, [[106, 40], [108, 52]], 1.1);
	// The bundle, and the new app peeking out of it.
	solid(c, roundRect(96, 56, 116, 70, 1.5), 1.2);
	draw(c.s, [[96, 60], [116, 60]], 0.9);
	for (const x of [99, 102, 105]) dot(c.s, x, 58, 0.7);
	draw(c.s, [[100, 64], [111, 64]], 0.8);
	tinted(c, [[92, 62], [100, 56], [104, 50], [108, 56], [118, 60], [118, 84], [104, 92], [90, 84]], LILAC, () => {
		draw(c.s, [[96, 70], [104, 74], [114, 68]], 0.9);
		shade(c.s, [[106, 78], [118, 70], [118, 84], [106, 90]], -0.9, 1.8);
	});
	draw(c.s, [[101, 52], [104, 48], [108, 52]], 1.2);
	done('create', c);
}

// typescript-plugin: a badger proofreader in reading glasses with a red pencil.
function badger() {
	const c = cast(7401);
	// Shoulders and a sweater.
	tinted(c, [[14, 120], [20, 96], [40, 86], [80, 86], [100, 96], [106, 120]], GREEN, () => {
		draw(c.s, arc(60, 88, 14, 6, 10, 170, 8), 1.1);
		for (let x = 24; x < 100; x += 8) draw(c.s, [[x, 104], [x + 3, 108], [x + 6, 104]], 0.6);
	});
	for (const side of [-1, 1]) solid(c, oval(60 + side * 30, 30, 7, 7), 1.4);
	const head = soft([[60, 16], [80, 22], [92, 44], [86, 66], [70, 82], [60, 86], [50, 82], [34, 66], [28, 44], [40, 22]]);
	solid(c, head, 1.7);
	// The two dark bands either side of the white stripe.
	for (const side of [-1, 1]) {
		const band = soft([[60 + side * 5, 18], [60 + side * 18, 24], [60 + side * 24, 46], [60 + side * 22, 62], [60 + side * 14, 66], [60 + side * 7, 48]]);
		shade(c.s, band, side * 1.1, 1.3);
		shade(c.s, band, side * -0.4, 1.6);
		draw(c.s, band, 0.8);
	}
	solid(c, oval(60, 74, 6, 4.5), 1.3);
	dot(c.s, 60, 73, 2.4);
	draw(c.s, arc(60, 78, 5, 3, 20, 160, 6), 1);
	for (const x of [48, 72]) {
		solid(c, oval(x, 52, 8, 7, 0, 22), 1.4);
		dot(c.s, x + 1, 53, 1.8);
	}
	draw(c.s, [[56, 51], [64, 51]], 1.2);
	draw(c.s, [[40, 50], [32, 46]], 1);
	draw(c.s, [[80, 50], [88, 46]], 1);
	// The red pencil, held up, and the page with one red line under a word.
	tinted(c, [[84, 102], [104, 64], [109, 66], [89, 104]], RED, () => draw(c.s, [[96, 84], [101, 86]], 0.6), 1.2);
	solid(c, [[104, 64], [108, 56], [109, 66]], 1);
	solid(c, oval(86, 104, 6, 5), 1.3);
	solid(c, [[8, 120], [12, 98], [42, 100], [40, 120]], 1.3);
	for (const y of [104, 109, 114]) draw(c.s, [[16, y], [36, y + 0.5]], 0.7);
	draw(c.s, [[17, 111], [22, 110], [27, 112], [32, 110]], 1.1);
	done('typescript-plugin', c);
}

// vitest-browser: a crash-test dummy, a bit dazed, thumb up.
function dummy() {
	const c = cast(7501);
	ground(c, 18, 102);
	for (const x of [48, 70]) {
		solid(c, roundRect(x - 5, 84, x + 5, GROUND - 4, 3));
		solid(c, roundRect(x - 7, GROUND - 5, x + 8, GROUND, 2));
		loop(c.s, oval(x, 95, 3, 2), 0.8);
	}
	tinted(c, roundRect(40, 52, 78, 88, 7), YELLOW, () => {
		draw(c.s, [[46, 62], [72, 62]], 0.8);
		shade(c.s, [[66, 54], [76, 56], [76, 86], [66, 86]], -0.9, 2.2);
		loop(c.s, oval(59, 74, 4, 4), 0.9);
	});
	// The arm with its thumb up, and the hanging arm.
	solid(c, roundRect(78, 56, 88, 74, 4));
	solid(c, roundRect(80, 40, 89, 58, 4));
	solid(c, oval(85, 37, 6, 5));
	draw(c.s, [[83, 33], [84, 24], [88, 25], [88, 33]], 1.3);
	solid(c, roundRect(30, 56, 40, 86, 4));
	loop(c.s, oval(35, 71, 3, 2), 0.8);
	solid(c, oval(35, 90, 5, 5));
	solid(c, roundRect(54, 44, 64, 54, 2));
	solid(c, oval(59, 30, 16, 17), 1.7);
	// The crash target on the head: two quadrants dark, two yellow.
	const cx = 66;
	const cy = 26;
	tinted(c, [[cx, cy], ...arc(cx, cy, 6, 6, 0, 90, 6)], YELLOW, () => {}, 0.8);
	tinted(c, [[cx, cy], ...arc(cx, cy, 6, 6, 180, 270, 6)], YELLOW, () => {}, 0.8);
	shade(c.s, [[cx, cy], ...arc(cx, cy, 6, 6, 90, 180, 6)], 0.8, 0.9);
	shade(c.s, [[cx, cy], ...arc(cx, cy, 6, 6, 270, 360, 6)], 0.8, 0.9);
	loop(c.s, oval(cx, cy, 6, 6, 0, 18), 1);
	// Dazed swirl eyes, a wobbly mouth and stars round the head.
	for (const x of [51, 61]) draw(c.s, arc(x, 34, 3, 3, 0, 300, 10).map(([px, py], i) => [x + (px - x) * (0.4 + i * 0.06), 34 + (py - 34) * (0.4 + i * 0.06)] as P), 1);
	draw(c.s, [[50, 42], [53, 40.5], [56, 42], [59, 40.5], [62, 42]], 1.1);
	for (const [x, y] of [[36, 16], [82, 12], [26, 30]] as P[]) {
		const star: P[] = Array.from({ length: 10 }, (_, i) => {
			const a = (i * Math.PI) / 5 - Math.PI / 2;
			const r = i % 2 ? 2 : 4.5;
			return [x + Math.cos(a) * r, y + Math.sin(a) * r];
		});
		tinted(c, star, YELLOW, () => {}, 0.9);
	}
	done('vitest-browser', c);
}

// analyzer: a bloodhound detective, one eye huge through his magnifying glass.
function hound() {
	const c = cast(7601);
	tinted(c, soft([[10, 132], [20, 98], [44, 89], [76, 89], [100, 98], [110, 132]]), KRAFT, () => {
		draw(c.s, [[60, 92], [50, 120]], 1.1);
		draw(c.s, [[60, 92], [70, 120]], 1.1);
		shade(c.s, [[78, 94], [98, 100], [104, 120], [80, 120]], -0.9, 2.2);
	});
	// The long ears, then the head and its droopy jowls.
	for (const side of [-1, 1]) {
		const ear = soft([[60 + side * 16, 32], [60 + side * 30, 42], [60 + side * 35, 74], [60 + side * 27, 90], [60 + side * 18, 76], [60 + side * 16, 50]]);
		solid(c, ear, 1.5);
		shade(c.s, ear, side * 0.9, 1.6);
	}
	solid(c, soft([[60, 24], [77, 31], [80, 58], [76, 80], [60, 89], [44, 80], [40, 58], [43, 31]]), 1.7);
	for (const y of [40, 44]) draw(c.s, arc(60, y, 9, 2, 200, 340, 8), 0.8);
	solid(c, oval(60, 74, 9, 6), 1.4);
	solid(c, oval(60, 70, 5.5, 3.6), 1.2);
	shade(c.s, oval(60, 70, 5.5, 3.6), 0.4, 0.9);
	draw(c.s, [[60, 74], [60, 79]], 1);
	draw(c.s, arc(56, 79, 4, 3, 0, 160, 6), 1);
	draw(c.s, arc(64, 79, 4, 3, 20, 180, 6), 1);
	// The near eye, droopy; the other huge behind the lens.
	draw(c.s, arc(52, 54, 4, 3, 200, 340, 6), 1.2);
	dot(c.s, 52, 56, 1.8);
	draw(c.s, arc(52, 60, 4, 2, 20, 160, 6), 0.8);
	tinted(c, oval(72, 56, 13, 13, 0, 28), BLUE, () => {
		loop(c.s, oval(72, 56, 8.5, 9), 1.3);
		dot(c.s, 71, 57, 4.2);
		draw(c.s, arc(72, 66, 7, 3, 30, 150, 8), 0.9);
		draw(c.s, arc(76, 50, 4, 4, 200, 260, 4), 1);
	}, 2.2);
	draw(c.s, [[82, 66], [96, 86]], 3.4);
	solid(c, oval(98, 90, 6, 5));
	// A checked cap with its brim.
	const cap: P[] = [...arc(60, 32, 19, 12, 180, 360, 14), [80, 34], [40, 34]];
	solid(c, cap, 1.5);
	shade(c.s, cap, 0.7, 2.4);
	shade(c.s, cap, -0.7, 2.4);
	solid(c, [[38, 33], [50, 30], [70, 30], [82, 33], [74, 37], [46, 37]], 1.3);
	draw(c.s, [[60, 20], [60, 16]], 1.3);
	done('analyzer', c);
}

// ui: a headless dress form in a smart waistcoat, a tape measure round its neck.
function form() {
	const c = cast(7701);
	ground(c, 22, 98);
	draw(c.s, [[60, 90], [60, GROUND - 6]], 2.4);
	draw(c.s, [[60, GROUND - 6], [40, GROUND]], 1.8);
	draw(c.s, [[60, GROUND - 6], [80, GROUND]], 1.8);
	draw(c.s, [[60, GROUND - 6], [60, GROUND]], 1.8);
	const torso = soft([[46, 26], [74, 26], [88, 34], [86, 56], [80, 70], [84, 88], [60, 94], [36, 88], [40, 70], [34, 56], [32, 34]], 1);
	solid(c, torso, 1.8);
	// The waistcoat, its buttons, and a little switch pinned on like a brooch.
	tinted(c, [[46, 30], [60, 54], [74, 30], [86, 36], [84, 56], [79, 70], [83, 87], [60, 93], [37, 87], [41, 70], [36, 56], [34, 36]], GREEN, () => {
		for (const y of [60, 70, 80]) loop(c.s, oval(60, y, 2.4, 2.4, 0, 12), 1);
		draw(c.s, [[60, 54], [60, 92]], 0.8);
		shade(c.s, [[74, 38], [84, 40], [82, 66], [74, 66]], -0.9, 2.2);
		loop(c.s, roundRect(40, 44, 52, 50, 3), 1);
		dot(c.s, 49, 47, 2);
	});
	// The neck knob where a head would go, and the tape measure round it.
	solid(c, roundRect(54, 16, 66, 27, 3), 1.5);
	solid(c, oval(60, 15, 7, 2.6), 1.3);
	tinted(c, [[52, 24], [68, 24], [72, 30], [70, 62], [65, 62], [66, 31], [54, 31], [53, 66], [48, 66], [48, 30]], YELLOW, () => {
		for (let y = 36; y < 64; y += 4) {
			draw(c.s, [[48.5, y], [51, y]], 0.6);
			draw(c.s, [[66.5, y - 2], [69, y - 2]], 0.6);
		}
	}, 1.1);
	done('ui', c);
}

// compiler: a beaver in a hard hat unrolling a plan, a pencil behind its ear.
function beaver(c: Cast, x: number, y: number, k: number, full: boolean) {
	const at = (pts: P[]): P[] => pts.map(([px, py]) => [x + px * k, y + py * k]);
	for (const side of [-1, 1]) solid(c, at(oval(side * 15, -16, 5, 5)), 1.3);
	solid(c, at(soft([[0, -25], [17, -18], [21, -2], [15, 14], [0, 19], [-15, 14], [-21, -2], [-17, -18]])), 1.6);
	solid(c, at(oval(0, 6, 10, 7)), 1.3);
	dot(c.s, x, y + 2 * k, 2.4 * k);
	draw(c.s, at([[0, 4], [0, 9]]), 1);
	solid(c, at(roundRect(-4, 9, 4, 18, 1)), 1.2);
	draw(c.s, at([[0, 9], [0, 18]]), 0.8);
	eyes(c, x - 8 * k, x + 8 * k, y - 6 * k, 1.9 * k);
	for (const side of [-1, 1]) for (const dy of [0, 3]) draw(c.s, at([[side * 9, 6 + dy], [side * 19, 4 + dy * 1.6]]), 0.6);
	if (!full) return;
	tinted(c, at([...arc(0, -18, 18, 13, 180, 360, 14), [20, -16], [-20, -16]]), YELLOW, () => draw(c.s, at([[0, -31], [0, -18]]), 1));
	draw(c.s, at([[-23, -16], [23, -16]]), 1.6);
	tinted(c, at([[14, -12], [34, -26], [36, -23], [16, -9]]), YELLOW, () => {}, 1);
	solid(c, at([[34, -26], [40, -29], [36, -23]]), 0.9);
}
function compiler() {
	const c = cast(7801);
	ground(c, 6, 114);
	// The flat tail behind, cross-hatched.
	const tail: P[] = [[78, 96], [104, 86], [114, 92], [106, 104], [80, 104]];
	solid(c, tail, 1.4);
	shade(c.s, tail, 0.7, 2.4);
	shade(c.s, tail, -0.7, 2.4);
	solid(c, [[36, GROUND], ...soft([[34, 84], [42, 64], [60, 58], [78, 64], [86, 84]], 1).slice(1, -1), [84, GROUND]], 1.6);
	shade(c.s, [[72, 66], [84, 80], [82, GROUND - 1], [74, GROUND - 1]], -0.9, 2.2);
	beaver(c, 60, 44, 1, true);
	// The plan, unrolled between its paws.
	tinted(c, [[24, 74], [96, 72], [98, 100], [22, 102]], BLUE, () => {
		for (let x = 32; x < 96; x += 10) draw(c.s, [[x, 74], [x, 100]], 0.4);
		for (let y = 80; y < 100; y += 7) draw(c.s, [[24, y], [97, y - 0.5]], 0.4);
		loop(c.s, roundRect(34, 80, 58, 94, 1), 1.1);
		loop(c.s, roundRect(64, 78, 88, 90, 1), 1.1);
		draw(c.s, [[58, 86], [64, 85]], 1);
	}, 1.4);
	solid(c, oval(23, 88, 4, 15), 1.3);
	solid(c, oval(97, 86, 4, 15), 1.3);
	for (const x of [30, 90]) solid(c, oval(x, 74, 6, 4.5), 1.3);
	done('compiler', c);
}

// bundler: a kangaroo carrying a parcel, the beaver riding in its pouch.
function bundler() {
	const c = cast(7901);
	ground(c, 10, 110);
	solid(c, [[78, 96], [104, 104], [114, 106], [102, 108], [78, 104]], 1.4);
	for (const x of [44, 70]) solid(c, [[x - 6, 98], [x - 10, GROUND], [x + 12, GROUND], [x + 6, 98]], 1.4);
	solid(c, soft([[38, 102], [30, 72], [40, 46], [60, 40], [80, 46], [90, 72], [82, 102]]), 1.7);
	shade(c.s, [[76, 50], [86, 72], [80, 98], [74, 98]], -0.9, 2.2);
	// The head, ears up.
	for (const side of [-1, 1]) {
		const ear = soft([[60 + side * 6, 18], [60 + side * 11, 2], [60 + side * 15, 0], [60 + side * 18, 4], [60 + side * 16, 20]], 1);
		solid(c, ear, 1.4);
		draw(c.s, [[60 + side * 11, 16], [60 + side * 14, 4]], 0.7);
	}
	solid(c, soft([[60, 13], [73, 18], [77, 30], [70, 43], [60, 47], [50, 43], [43, 30], [47, 18]]), 1.6);
	solid(c, oval(60, 38, 8, 6), 1.3);
	dot(c.s, 60, 35, 2);
	draw(c.s, arc(60, 40, 4, 2.5, 20, 160, 6), 1);
	eyes(c, 53, 67, 27, 1.9);
	// The pouch, and the beaver from the compiler's card peeking out.
	beaver(c, 60, 72, 0.62, false);
	solid(c, [[40, 76], [80, 76], [78, 92], [60, 98], [42, 92]], 1.5);
	draw(c.s, [[44, 78], [76, 78]], 0.9);
	// The arms, one round a parcel.
	tinted(c, roundRect(82, 52, 108, 74, 1.5), KRAFT, () => {
		draw(c.s, [[95, 52], [95, 74]], 1.1);
		draw(c.s, [[82, 63], [108, 63]], 1.1);
		draw(c.s, [[95, 52], [90, 47], [95, 50], [100, 47], [95, 52]], 1);
	});
	draw(c.s, [[80, 54], [90, 60], [96, 70]], 2);
	solid(c, oval(96, 72, 4, 3.5));
	draw(c.s, [[40, 54], [30, 66], [34, 74]], 2);
	solid(c, oval(35, 76, 4, 3.5));
	done('bundler', c);
}

// web: a spider weaving a web in the shape of a web page.
function web() {
	const c = cast(8001);
	const frame: P[] = [[12, 12], [108, 12], [108, 104], [12, 104]];
	for (const [x, y] of frame) draw(c.s, [[x, y], [60, 58]], 0.6);
	draw(c.s, [...frame, frame[0]!].map(([x, y], i) => [x + (i % 2 ? 0.8 : -0.8), y] as P), 0.9);
	draw(c.s, [[12, 28], [108, 28]], 0.9);
	for (const x of [16, 20, 24]) dot(c.s, x, 20, 1.2);
	draw(c.s, [[30, 20], [90, 20]], 0.6);
	draw(c.s, [[46, 28], [46, 104]], 0.8);
	for (let y = 40; y < 100; y += 10) draw(c.s, [[16, y], [42, y]], 0.5);
	for (const y of [86, 94]) draw(c.s, [[52, y], [104, y]], 0.5);
	for (const [x0, y0, x1, y1] of [[18, 34, 40, 44], [80, 36, 104, 54]] as const) draw(c.s, [[x0, y0], [x1, y1]], 0.5);
	draw(c.s, [[60, 0], [60, 40]], 0.8);
	// The spider: eight legs, a body and a head full of eyes.
	for (const side of [-1, 1])
		for (const [i, lift] of [[0, -16], [1, -6], [2, 6], [3, 16]] as const) {
			const out = 18 + (i === 1 || i === 2 ? 6 : 0);
			draw(c.s, [[60 + side * 6, 60 + lift * 0.3], [60 + side * out, 54 + lift], [60 + side * (out + 8), 64 + lift * 1.3]], 1.6);
		}
	tinted(c, oval(60, 70, 13, 14), LILAC, () => {
		draw(c.s, [[54, 66], [60, 70], [66, 66]], 0.9);
		draw(c.s, [[55, 74], [60, 78], [65, 74]], 0.9);
		shade(c.s, oval(65, 74, 6, 8), -0.9, 2);
	}, 1.6);
	solid(c, oval(60, 50, 10, 9), 1.6);
	for (const [x, y, r] of [[56, 48, 2.6], [64, 48, 2.6], [52.5, 53, 1.4], [67.5, 53, 1.4]] as const) {
		loop(c.s, oval(x, y, r, r, 0, 12), 0.8);
		dot(c.s, x + 0.4, y + 0.4, r * 0.5);
	}
	draw(c.s, arc(60, 54, 3, 2, 20, 160, 6), 0.9);
	done('web', c);
}

// runtime: a squirrel with full cheeks keeping its acorns.
function acorn(c: Cast, x: number, y: number, k = 1) {
	tinted(c, oval(x, y + 2 * k, 4.5 * k, 5.5 * k), KRAFT, () => {}, 1.1);
	const cap: P[] = [...arc(x, y, 5.5 * k, 4 * k, 180, 360, 8), [x + 5.5 * k, y + 0.5], [x - 5.5 * k, y + 0.5]];
	solid(c, cap, 1.1);
	shade(c.s, cap, 0.8, 1.2);
	draw(c.s, [[x, y - 4 * k], [x + 1, y - 6.5 * k]], 1);
}
function runtime() {
	const c = cast(8101);
	ground(c, 6, 114);
	// The bushy tail curled up behind.
	const tail = fluff(soft([[62, 100], [86, 96], [104, 78], [108, 50], [100, 24], [84, 12], [68, 16], [78, 30], [84, 50], [78, 70], [64, 82]]), 9, 3);
	solid(c, tail, 1.5);
	for (const [x, y, a] of [[92, 40, 1.2], [94, 66, 0.4], [80, 88, -0.4], [86, 22, 1.4]] as const) shade(c.s, oval(x, y, 7, 9, a * 30), a, 1.7);
	for (const x of [42, 62]) solid(c, oval(x, GROUND - 3, 9, 4), 1.3);
	solid(c, soft([[32, GROUND - 3], [28, 80], [38, 62], [52, 56], [66, 62], [74, 80], [72, GROUND - 3]]), 1.6);
	solid(c, oval(51, 84, 11, 14), 1);
	// The head with stuffed cheeks.
	for (const side of [-1, 1]) solid(c, [[50 + side * 8, 30], [50 + side * 13, 16], [50 + side * 16, 30]], 1.3);
	solid(c, soft([[50, 25], [65, 31], [74, 46], [66, 60], [50, 63], [34, 60], [26, 46], [35, 31]]), 1.6);
	draw(c.s, arc(36, 50, 6, 5, 100, 250, 6), 0.8);
	draw(c.s, arc(64, 50, 6, 5, -70, 80, 6), 0.8);
	dab(c.s, oval(34, 51, 4, 3), RED);
	dab(c.s, oval(66, 51, 4, 3), RED);
	eyes(c, 43, 57, 40, 2.3);
	dot(c.s, 50, 49, 1.8);
	draw(c.s, [[47, 53], [50, 55], [53, 53]], 1);
	// Paws round one acorn, two more at its feet.
	acorn(c, 50, 70, 1.3);
	for (const x of [42, 58]) solid(c, oval(x, 74, 4.5, 3.5), 1.2);
	acorn(c, 20, 100);
	acorn(c, 28, 102, 0.85);
	done('runtime', c);
}

// serializer: a tortoise off on a journey, a tagged trunk strapped to its shell.
function serializer() {
	const c = cast(8201);
	ground(c, 6, 114);
	for (const x of [28, 46, 70, 86]) solid(c, roundRect(x - 5, 88, x + 5, GROUND, 4), 1.3);
	solid(c, soft([[96, 84], [104, 77], [116, 79], [119, 90], [110, 96], [98, 94]]), 1.5);
	dot(c.s, 110, 85, 1.8);
	draw(c.s, arc(112, 90, 4, 2, 20, 120, 4), 1);
	solid(c, [[14, 92], [8, 96], [16, 96]], 1.2);
	const shell: P[] = [...arc(56, 92, 46, 34, 180, 360, 20), [102, 94], [10, 94]];
	solid(c, shell, 1.8);
	for (const [x, y] of [[30, 82], [56, 78], [82, 82], [42, 66], [70, 66]] as P[]) {
		const plate = Array.from({ length: 6 }, (_, i) => [x + Math.cos((i * Math.PI) / 3) * 9, y + Math.sin((i * Math.PI) / 3) * 7] as P);
		loop(c.s, plate, 0.9);
	}
	shade(c.s, [[74, 64], [98, 80], [100, 92], [80, 92]], -0.9, 2.2);
	draw(c.s, [[10, 94], [102, 94]], 1.4);
	// The trunk on top, two straps round the shell, a luggage tag.
	tinted(c, roundRect(32, 30, 80, 62, 3), BLUE, () => {
		draw(c.s, [[32, 40], [80, 40]], 1);
		for (const x of [42, 70]) {
			draw(c.s, [[x - 2, 30], [x - 2, 62]], 0.9);
			draw(c.s, [[x + 2, 30], [x + 2, 62]], 0.9);
		}
		loop(c.s, roundRect(53, 37, 59, 44, 1), 1);
		shade(c.s, [[72, 42], [79, 42], [79, 61], [72, 61]], -0.9, 1.8);
	});
	solid(c, roundRect(50, 24, 62, 30, 2), 1.2);
	for (const x of [40, 72]) draw(c.s, [[x, 62], [x - 6, 74], [x - 8, 92]], 1.1);
	draw(c.s, [[80, 46], [88, 52]], 0.8);
	tinted(c, [[86, 50], [98, 46], [101, 54], [89, 58]], YELLOW, () => draw(c.s, [[90, 53], [97, 51]], 0.7), 1);
	done('serializer', c);
}

// Shown when no card matches: a tumbleweed, and the empty ground it rolls along.
function tumbleweed() {
	const c = cast(8301);
	loop(c.s, oval(20, 20, 18, 17, 0, 24), 0.9);
	for (let i = 0; i < 26; i++) {
		const a = i * 2.39;
		const r = 4 + ((i * 7) % 12);
		draw(c.s, arc(20 + Math.cos(a) * (16 - r) * 0.5, 20 + Math.sin(a) * (16 - r) * 0.5, r, r * 0.8, i * 37, i * 37 + 140, 6), 0.6);
	}
	write('packages-roster-tumbleweed', finish(c.s, '0 0 40 40', [oval(20, 20, 18, 17)], c.marks));
	const g = cast(8351);
	draw(g.s, [[0, 4], [240, 4.5]], 1.3);
	shade(g.s, box(10, 6, 230, 10), 0.5, 3);
	for (const x of [30, 120, 200]) for (const [dx, dy] of [[-2, -4], [0, -6], [2, -3.5]]) draw(g.s, [[x, 4], [x + dx, 4 + dy]], 0.8);
	write('packages-roster-ground', finish(g.s, '0 -4 240 16', [], g.marks));
}

// A card's bottom-right corner, folded up a little, as if about to be turned over; the paper patch hides the card's own corner.
function corner() {
	const c = cast(8401);
	const gap: P[] = [[12, 41], [41, 12], [41, 41]];
	c.paper.push(gap);
	shade(c.s, [[16, 40], [40, 16], [40, 40]], -0.8, 1.8);
	const flap: P[] = [[12, 39], [39, 12], [24, 24]];
	solid(c, flap, 1.5);
	draw(c.s, [[17, 32], [32, 17]], 0.5);
	write('packages-roster-corner', finish(c.s, '0 0 40 40', c.paper, c.marks));
}

core();
corner();
router();
create();
badger();
dummy();
hound();
form();
compiler();
bundler();
web();
runtime();
serializer();
tumbleweed();
