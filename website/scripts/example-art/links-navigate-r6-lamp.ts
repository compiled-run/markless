// The genie's lamp for Links "your function can change the page": the cushion, the brass lamp and its lid, two puffs of smoke, the genie out of the spout, his bubble and the burst.
// Run from website/: node --experimental-strip-types scripts/example-art/links-navigate-r6-lamp.ts
import { arc, dab, dot, draw, loop, shade, sheet, write } from './kit.ts';
import type { P } from '../../components/figures/ink/ink.ts';
import { ellipse } from '../../components/figures/ink/desk.ts';
import { finish, onAccent } from './computed-chain-kit.ts';

const BRASS = '#f2c46b';
const TEAL = '#8fcfc0';
const SMOKE = '#d9cff0';
const SKIN = '#b9a6e6';
const RUBY = '#e7707a';
const CREAM = '#fbf6ea';
const GOLD = '#ffd84d';

// A Catmull-Rom curve through a few hand-placed points.
function smooth(points: P[], closed = false, steps = 6): P[] {
	const n = points.length;
	const at = (i: number) => points[closed ? (i + n) % n : Math.max(0, Math.min(n - 1, i))]!;
	const out: P[] = [];
	for (let i = 0; i < (closed ? n : n - 1); i++) {
		const [p0, p1, p2, p3] = [at(i - 1), at(i), at(i + 1), at(i + 2)];
		for (let k = 0; k < steps; k++) {
			const t = k / steps;
			const t2 = t * t;
			const t3 = t2 * t;
			const c = (a: number, b: number, d: number, e: number) =>
				0.5 * (2 * b + (-a + d) * t + (2 * a - 5 * b + 4 * d - e) * t2 + (-a + 3 * b - 3 * d + e) * t3);
			out.push([c(p0[0], p1[0], p2[0], p3[0]), c(p0[1], p1[1], p2[1], p3[1])]);
		}
	}
	if (!closed) out.push(points[n - 1]!);
	return out;
}

const shift = (points: P[], dx: number, dy = 0): P[] => points.map(([x, y]) => [x + dx, y + dy] as P);

// A puffy cloud: bumps of radius r around an ellipse.
function cloud(cx: number, cy: number, rx: number, ry: number, bumps: number, seed: number): P[] {
	const out: P[] = [];
	for (let i = 0; i < bumps; i++) {
		const a0 = (i / bumps) * Math.PI * 2;
		const a1 = ((i + 1) / bumps) * Math.PI * 2;
		const swell = 1 + (((seed * (i + 3)) % 7) / 7) * 0.25;
		for (let k = 0; k <= 5; k++) {
			const a = a0 + ((a1 - a0) * k) / 5;
			const bulge = Math.sin((k / 5) * Math.PI) * 0.22 * swell;
			out.push([cx + Math.cos(a) * rx * (1 + bulge), cy + Math.sin(a) * ry * (1 + bulge)]);
		}
	}
	return out;
}

// The cushion the lamp sits on, 200 x 38, cut from y 112: its top runs along y 128.
function cushion(): string {
	const s = sheet(7101);
	
	const body: P[] = [...smooth([[18, 128], [16, 136], [22, 142], [100, 146], [178, 142], [184, 136], [182, 128]]), ...arc(100, 128, 82, 9, 0, -180, 24)];
	dab(s, body, TEAL);
	const marks = onAccent(s, () => {
		loop(s, body, 1.6);
		draw(s, arc(100, 128, 80, 9, 10, 170, 24), 1);
		shade(s, smooth([[30, 137], [100, 144], [170, 137], [176, 141], [100, 146], [24, 141]]), -0.9, 2.2);
		for (let x = 40; x <= 160; x += 30) {
			draw(s, [[x - 8, 131], [x, 137], [x + 8, 131]], 0.6);
			dot(s, x, 136.5, 0.9);
		}
	});
	let tassels = '';
	for (const side of [-1, 1]) {
		const x = 100 + side * 82;
		const tuft: P[] = [[x - 2.5, 131], [x + 2.5, 131], [x + 4.5 * side + 1, 144], [x - 4.5 * side, 144]];
		dab(s, tuft, GOLD);
		tassels += onAccent(s, () => {
			loop(s, tuft, 0.9);
			for (const k of [-1.5, 0, 1.5]) draw(s, [[x + k * 0.6, 134], [x + k + side, 143]], 0.4);
			loop(s, ellipse(x, 130, 2.6, 2, 10), 0.9);
		});
	}
	draw(s, [[6, 147], [60, 148.5], [140, 148.5], [194, 147]], 0.8);
	return finish(s, '0 112 200 38', [], marks + tassels);
}

// The lamp, 120 x 56 front-on: foot, round bowl, a neck the lid sits on, a long spout to the right, the handle curling on the left.
const BOWL: P[] = smooth([[30, 30], [40, 24], [52, 23], [70, 24.5], [84, 29], [90, 34], [84, 41], [66, 45], [48, 45], [34, 42], [26, 37], [30, 30]], false, 5);
const SPOUT: P[] = smooth([[82, 28], [94, 25], [106, 19.5], [114, 15], [117.5, 15.5], [116, 18], [108, 24], [96, 32], [88, 37]], false, 5);
const NECK: P[] = [[44, 24.5], [46, 18], [58, 18], [60, 24.5]];
const FOOT: P[] = [[46, 45], [44, 49], [38, 51], [38, 54], [66, 54], [66, 51], [60, 49], [58, 45]];
const HANDLE_OUT: P[] = smooth([[30, 30], [20, 24], [9, 24], [4, 31], [8, 39], [18, 40], [27, 37]]);
const HANDLE_IN: P[] = smooth([[28, 32.5], [20, 28.5], [12, 28.5], [9, 32], [12, 36], [19, 36.5], [26.5, 34.5]]);

function lamp(): string {
	const s = sheet(7201);
	const handle = [...HANDLE_OUT, ...[...HANDLE_IN].reverse()];
	for (const part of [handle, FOOT, NECK, SPOUT, BOWL]) dab(s, part, BRASS);
	const marks = onAccent(s, () => {
		loop(s, handle, 1.4);
		loop(s, FOOT, 1.4);
		loop(s, NECK, 1.3);
		draw(s, SPOUT, 1.6);
		loop(s, BOWL, 1.7);
		// The band round the bowl and the rim of the neck.
		draw(s, smooth([[29, 33], [48, 37], [70, 37], [88, 33]]), 0.8);
		draw(s, smooth([[29, 35], [48, 39.5], [70, 39.5], [88.5, 35.5]]), 0.6);
		for (let x = 36; x <= 82; x += 7.5) dot(s, x, 36.6 + Math.sin(((x - 36) / 46) * Math.PI) * 1.8, 0.65);
		loop(s, ellipse(52, 18, 7, 1.6, 14), 1);
		// Shadow under the bowl, the spout and the foot; the bright top is left bare.
		shade(s, smooth([[30, 39], [48, 44.5], [70, 44.5], [86, 38], [80, 43], [60, 46], [40, 45]]), -0.9, 1.6);
		shade(s, [[90, 33], [104, 25], [110, 22], [98, 31], [90, 36.5]], -0.6, 1.7);
		shade(s, [[46, 48], [60, 48], [64, 52], [40, 52]], -0.9, 1.6);
		shade(s, [[8, 36], [16, 39.5], [26, 37], [18, 36.5], [11, 34]], -0.9, 1.4);
		// The shine where it has been rubbed.
		draw(s, smooth([[38, 28.5], [46, 26.5], [54, 26.2]]), 0.7);
	});
	const shine = `<path fill="#fff" opacity=".55" d="M40 29.4Q47 27.2 54 27.2Q47 29 41 31Z"/>`;
	return finish(s, '0 0 120 56', [], marks + shine);
}

// The lid, 20 x 14: a little dome and its knob, sitting on the neck at its own bottom edge.
function lid(): string {
	const s = sheet(7301);
	const dome: P[] = [...arc(10, 12, 8, 7, 180, 360, 14), [18, 12.6], [2, 12.6]];
	const knob = ellipse(10, 3.6, 2.4, 2.4, 12);
	dab(s, dome, BRASS);
	dab(s, knob, BRASS);
	const marks = onAccent(s, () => {
		loop(s, dome, 1.2);
		loop(s, knob, 1);
		shade(s, [[12, 6.4], [17, 9], [17.5, 12], [12, 12]], -0.9, 1.4);
	});
	return finish(s, '0 0 20 14', [], marks);
}

// Two puffs of smoke, 48 x 64 each, both rising from the spout at the bottom right (x 44, y 62) and curling left: a thin curl, then a billow.
function smoke(): string {
	const s = sheet(7401);
	const frames: string[] = [];
	// Each frame is drawn curling right from the bottom left, then mirrored in its cell.
	const mirrored = (ox: number, paint: () => string) => {
		const from = s.wash.length;
		const marks = paint();
		const wash = s.wash.slice(from);
		s.wash = s.wash.slice(0, from);
		frames.push(`<g transform="translate(${2 * ox + 48} 0) scale(-1 1)">${wash}${marks}</g>`);
	};
	mirrored(0, () => {
		const wisp: P[] = smooth([[4, 62], [8, 54], [5, 46], [11, 38], [20, 34], [24, 27], [19, 22], [14, 25], [17, 29]], false, 6);
		const wispSide: P[] = shift(wisp, 5, -1);
		dab(s, [...wisp, ...[...wispSide].reverse()], SMOKE);
		return onAccent(s, () => {
			draw(s, wisp, 1);
			draw(s, wispSide.slice(0, -8), 0.8);
		});
	});
	const ox = 48;
	mirrored(ox, () => {
		const column: P[] = smooth([[ox + 4, 62], [ox + 2, 52], [ox + 10, 44], [ox + 4, 36], [ox + 16, 30], [ox + 28, 34], [ox + 22, 42], [ox + 13, 48], [ox + 10, 56], [ox + 8, 62]], true, 5);
		const puffs = [cloud(ox + 18, 20, 13, 9, 7, 3), cloud(ox + 32, 9, 8, 6, 6, 5), cloud(ox + 12, 32, 7, 5, 5, 2)];
		dab(s, column, SMOKE);
		for (const puff of puffs) dab(s, puff, SMOKE);
		return onAccent(s, () => {
			draw(s, smooth([[ox + 4, 62], [ox + 2, 52], [ox + 10, 44], [ox + 4, 36], [ox + 10, 30]]), 1);
			draw(s, smooth([[ox + 8, 62], [ox + 10, 55], [ox + 16, 48], [ox + 22, 40]]), 0.8);
			for (const puff of puffs) loop(s, puff, 1);
			draw(s, arc(ox + 18, 21, 6, 3.4, 200, 330, 6), 0.6);
		});
	});
	return finish(s, '0 0 96 64', [], frames.join(''));
}

// The genie, 90 x 116: his smoke tail runs down and right into the spout at (72, 99). Arms crossed, a toothbrush still in his fist, a towel over a shoulder.
function genie(): string {
	const s = sheet(7501);
	const out: string[] = [];
	const hx = 46;
	const hy = 22;
	// The tail: a smoke ribbon curling down from the waist to the spout.
	const tailL: P[] = smooth([[33, 64], [34, 76], [48, 84], [60, 90], [71, 99]], false, 6);
	const tailR: P[] = smooth([[59, 64], [62, 72], [61, 79], [67, 88], [73.5, 99]], false, 6);
	const tail = [...tailL, ...[...tailR].reverse()];
	dab(s, tail, SMOKE);
	out.push(onAccent(s, () => {
		draw(s, tailL, 1.2);
		draw(s, tailR, 1.2);
		draw(s, smooth([[44, 70], [46, 76], [53, 79]]), 0.6);
		draw(s, smooth([[63, 89], [67, 93]]), 0.6);
	}));
	// The sash at the waist.
	const sash: P[] = [[32, 58], [60, 58], [59.5, 65], [32.5, 65]];
	// The body: broad shoulders to the waist.
	const torso: P[] = smooth([[33, 60], [26, 50], [27, 41], [36, 36.5], [hx, 35.5], [56, 36.5], [65, 41], [66, 50], [59, 60]], false, 5);
	dab(s, torso, SKIN);
	dab(s, sash, RUBY);
	// Arms crossed in front: the right forearm over the left.
	const armBack: P[] = smooth([[28, 44], [26, 52], [34, 55], [52, 53], [60, 50]], false, 5);
	const armFront: P[] = smooth([[64, 44], [66, 51], [58, 54.5], [40, 52.5], [31, 49.5]], false, 5);
	const band = (limb: P[], w: number, colour: string) =>
		`<path fill="none" stroke="${colour}" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round" d="M${limb.map(([x, y]) => `${x.toFixed(1)},${y.toFixed(1)}`).join('L')}"/>`;
	const arms = band(armBack, 7.6, '#2d2a24') + band(armBack, 5.4, SKIN) + band(armFront, 7.6, '#2d2a24') + band(armFront, 5.4, SKIN);
	out.push(onAccent(s, () => {
		draw(s, torso, 1.4);
		loop(s, sash, 1);
		draw(s, [[40, 58.5], [38, 65]], 0.5);
		draw(s, [[52, 58.5], [54, 65]], 0.5);
		shade(s, [[54, 38], [64, 42], [65, 50], [59, 57], [56, 50]], -0.9, 2);
		draw(s, arc(hx, 41, 7, 3, 20, 160, 8), 0.6);
	}));
	out.push(arms);
	// Gold cuffs, his fist with the toothbrush sticking up, the towel on his left shoulder.
	const cuffs = [ellipse(31.5, 49.6, 2.2, 3.4, 12), ellipse(58.5, 54.2, 2.2, 3.4, 12)];
	const fist = ellipse(28, 46.5, 3.6, 3.4, 14);
	const brush: P[] = [[25.8, 44], [22.4, 25], [24.6, 24.6], [28.4, 43.6]];
	const bristles: P[] = [[19.6, 25.6], [24.6, 24.6], [24, 19], [19, 20]];
	const towel: P[] = smooth([[56, 36.5], [63, 35.5], [68, 39], [70, 48], [66, 50], [63, 42], [57, 39.5]], true, 4);
	for (const cuff of cuffs) dab(s, cuff, GOLD);
	dab(s, fist, SKIN);
	dab(s, brush, '#9cc9ea');
	dab(s, bristles, CREAM);
	dab(s, towel, CREAM);
	out.push(onAccent(s, () => {
		for (const cuff of cuffs) loop(s, cuff, 0.8);
		loop(s, brush, 0.8);
		loop(s, bristles, 0.7);
		for (const y of [21, 23]) draw(s, [[19.6, y], [24.2, y - 0.6]], 0.45);
		loop(s, fist, 1);
		draw(s, [[26, 45], [29.6, 45]], 0.5);
		loop(s, towel, 1);
		for (const y of [44, 46.5]) draw(s, [[66, y], [69, y - 0.6]], 0.5);
	}));
	// Head, ears, a gold earring, the turban with its ruby, drawn a size up round the neck.
	const washFrom = s.wash.length;
	const head = ellipse(hx, hy, 10.5, 12, 26);
	const ears = [ellipse(hx - 10.5, hy + 1, 2.4, 3.6, 10), ellipse(hx + 10.5, hy + 1, 2.4, 3.6, 10)];
	const turban: P[] = smooth([[hx - 12, 16], [hx - 12.5, 9], [hx - 6, 3], [hx + 2, 1], [hx + 9, 3.4], [hx + 13, 9], [hx + 12, 16], [hx, 13.5]], true, 5);
	const plume: P[] = [[hx + 1, 2], [hx + 4, -3], [hx + 7, -2.6], [hx + 4, 2.6]];
	const ruby: P[] = [[hx, 9.4], [hx + 2.6, 12], [hx, 14.6], [hx - 2.6, 12]];
	for (const ear of ears) dab(s, ear, SKIN);
	dab(s, head, SKIN);
	dab(s, turban, CREAM);
	dab(s, plume, RUBY);
	dab(s, ruby, RUBY);
	dab(s, ellipse(hx + 10.8, hy + 6.4, 1.6, 1.6, 10), GOLD);
	out.push(onAccent(s, () => {
		for (const ear of ears) loop(s, ear, 0.9);
		loop(s, head, 1.3);
		loop(s, turban, 1.2);
		draw(s, smooth([[hx - 11, 9], [hx - 2, 6.5], [hx + 10, 9.5]]), 0.6);
		draw(s, smooth([[hx - 11.6, 12.5], [hx - 3, 10], [hx + 11.6, 12.5]]), 0.6);
		loop(s, plume, 0.8);
		loop(s, ruby, 0.8);
		loop(s, ellipse(hx + 10.8, hy + 6.4, 1.6, 1.6, 10), 0.6);
		// Half-shut, unimpressed eyes and a raised brow.
		for (const side of [-1, 1]) {
			const ex = hx + side * 4.4;
			draw(s, [[ex - 2.6, hy - 0.4], [ex + 2.6, hy - 0.4]], 1);
			draw(s, arc(ex, hy - 0.4, 2.6, 1.8, 10, 170, 6), 0.7);
			dot(s, ex, hy + 0.9, 0.8);
		}
		draw(s, [[hx - 7, hy - 5], [hx - 2.4, hy - 4.2]], 0.9);
		draw(s, smooth([[hx + 2, hy - 5], [hx + 4.6, hy - 6.6], [hx + 7.4, hy - 5.6]]), 0.9);
		// Nose, the moustache curling up, a flat mouth with toothpaste foam.
		draw(s, [[hx - 0.4, hy + 1], [hx - 1.8, hy + 5.6], [hx + 1, hy + 6]], 0.9);
		draw(s, smooth([[hx, hy + 7.4], [hx - 4, hy + 8.6], [hx - 8, hy + 7.6], [hx - 10, hy + 4.6], [hx - 8.4, hy + 3.8]]), 1.3);
		draw(s, smooth([[hx, hy + 7.4], [hx + 4, hy + 8.6], [hx + 8, hy + 7.6], [hx + 10, hy + 4.6], [hx + 8.4, hy + 3.8]]), 1.3);
		draw(s, [[hx - 2.6, hy + 10.4], [hx + 2.6, hy + 10.4]], 0.9);
		shade(s, [[hx + 4, hy - 9], [hx + 10, hy - 3], [hx + 9, hy + 5], [hx + 6, hy - 2]], -0.9, 1.8);
	}));
	// Toothpaste foam at the corner of his mouth.
	let foam = '';
	for (const [x, y, r] of [[hx + 3.6, hy + 10.6, 1.4], [hx + 5.4, hy + 11.8, 1], [hx + 2.6, hy + 12.2, 0.8]] as const) {
		const bubble = ellipse(x, y, r, r, 10);
		dab(s, bubble, CREAM);
		foam += onAccent(s, () => loop(s, bubble, 0.5));
	}
	const headWash = s.wash.slice(washFrom);
	s.wash = s.wash.slice(0, washFrom);
	const face = out.pop() ?? '';
	out.push(`<g transform="translate(${hx} 35) scale(1.3) translate(${-hx} -35)">${headWash}${face}${foam}</g>`);
	return finish(s, '0 -16 90 116', [], out.join(''));
}

// His bubble, 108 x 46: rounded, its tail to the right, toward his head.
function bubble(): string {
	const s = sheet(7601);
	const body: P[] = smooth([[6, 10], [30, 4], [62, 3.5], [92, 6], [100, 20], [94, 36], [62, 41], [30, 41], [6, 37], [2, 22]], true, 6);
	const tail: P[] = [[96, 15], [107, 24], [94, 29]];
	dab(s, body, CREAM);
	dab(s, tail, CREAM);
	const marks = onAccent(s, () => {
		loop(s, body, 1.3);
		draw(s, tail, 1.2);
	});
	return finish(s, '0 0 108 46', [], marks);
}

// The burst where he comes out, 64 x 40: a ring of smoke puffs round the spout and a few sparks.
function burst(): string {
	const s = sheet(7701);
	const puffs: P[][] = [];
	for (let i = 0; i < 7; i++) {
		const a = (i / 7) * Math.PI * 2 + 0.3;
		puffs.push(cloud(32 + Math.cos(a) * 22, 20 + Math.sin(a) * 12, 7, 5.2, 5, i + 2));
	}
	for (const puff of puffs) dab(s, puff, SMOKE);
	const marks = onAccent(s, () => {
		for (const puff of puffs) loop(s, puff, 0.9);
	});
	let sparks = '';
	for (const [x, y] of [[8, 4], [58, 6], [4, 34], [60, 33], [32, 1]] as const) {
		const star: P[] = [[x, y - 3], [x + 0.9, y - 0.9], [x + 3, y], [x + 0.9, y + 0.9], [x, y + 3], [x - 0.9, y + 0.9], [x - 3, y], [x - 0.9, y - 0.9]];
		dab(s, star, GOLD);
		sparks += onAccent(s, () => loop(s, star, 0.6));
	}
	return finish(s, '0 0 64 40', [], marks + sparks);
}

write('links-r6-lamp-cushion', cushion());
write('links-r6-lamp', lamp());
write('links-r6-lamp-lid', lid());
write('links-r6-lamp-smoke', smoke());
write('links-r6-lamp-genie', genie());
write('links-r6-lamp-bubble', bubble());
write('links-r6-lamp-burst', burst());
