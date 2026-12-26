// A mine-cart track seen from above with two sets of points: the cart takes the first branch whose lever is thrown, and only the track it runs on is laid in ink.
import { at, box, curve, ellipse, hatch, line, outline, pt, shape, stroke, wash } from '../pen.ts';
import type { P } from '../pen.ts';
import { ROUTES } from './model.ts';
import type { Route } from './model.ts';

export const W = 600;
export const H = 296;
const Y = 74;
const GAUGE = 8;
const SW1 = 140;
const SW2 = 320;
const END = 528;

const branch = (x: number): P[] => curve([[x, Y], [x + 46, Y + 6], [x + 84, Y + 42], [x + 100, Y + 100], [x + 102, Y + 150]], 8);
/** Each stretch of track once; a route is the stretches it runs over. */
const SEGMENTS: Record<string, P[]> = {
	start: [[18, Y], [SW1, Y]],
	middle: [[SW1, Y], [SW2, Y]],
	end: [[SW2, Y], [END, Y]],
	toGold: branch(SW1),
	toGems: branch(SW2),
};
const RUNS: Record<Route, string[]> = { gold: ['start', 'toGold'], gems: ['start', 'middle', 'toGems'], rocks: ['start', 'middle', 'end'] };
const DESTINATIONS: Record<Route, P> = { gold: [SW1 + 104, Y + 172], gems: [SW2 + 104, Y + 172], rocks: [END + 38, Y] };

function sleepers(run: P[], seedBase: number) {
	const pts = run.length > 2 ? run : curve(run, 20);
	let d = '';
	let next = 0;
	let walked = 0;
	for (let i = 1; i < pts.length; i++) {
		const a = pts[i - 1]!;
		const b = pts[i]!;
		const len = Math.hypot(b[0] - a[0], b[1] - a[1]);
		while (next <= walked + len) {
			const t = (next - walked) / len;
			const c: P = [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
			const nx = -(b[1] - a[1]) / len;
			const ny = (b[0] - a[0]) / len;
			const k = 13 + ((seedBase + next) % 3);
			d += `M${at(c[0] + nx * k)} ${at(c[1] + ny * k)}L${at(c[0] - nx * k)} ${at(c[1] - ny * k)}`;
			next += 17;
		}
		walked += len;
	}
	return d;
}

const offset = (run: P[], d: number): P[] =>
	run.map((p, i) => {
		const a = run[Math.max(0, i - 1)]!;
		const b = run[Math.min(run.length - 1, i + 1)]!;
		const l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
		return [p[0] - ((b[1] - a[1]) / l) * d, p[1] + ((b[0] - a[0]) / l) * d];
	});

function trackArt() {
	const ink: Record<string, { rails: string; sleepers: string }> = {};
	let pencil = '';
	let n = 0;
	for (const [name, raw] of Object.entries(SEGMENTS)) {
		const run = raw.length > 2 ? raw : curve(raw, 12);
		n++;
		ink[name] = {
			rails: line(offset(run, GAUGE), { w: 1.3, heavy: 0.6, seed: 3100 + n * 2, over: 0.3 }) + line(offset(run, -GAUGE), { w: 1.3, heavy: 0.6, seed: 3101 + n * 2, over: 0.3 }),
			sleepers: sleepers(run, n),
		};
		pencil += shape(offset(run, GAUGE), false) + shape(offset(run, -GAUGE), false) + sleepers(run, n + 7);
	}
	const stop = box(END + 2, Y - 14, END + 10, Y + 14, 1);
	return { ink, pencil, stop: outline(stop, { w: 1.2, heavy: 0.8, seed: 3120 }) + hatch(stop, 0.8, 1.8, 3121, { cluster: 3 }) };
}

/** The cart, drawn about its own centre facing along +x, for the CSS path it rides. */
function cartArt() {
	const tub = box(-20, -15, 20, 15, 4);
	const inner = box(-14, -9, 14, 9, 3);
	const lumps = [[-6, -2, 6, 5], [5, 2, 6, 5], [-2, 5, 4, 3]].map(([x, y, rx, ry], i) => outline(ellipse(x!, y!, rx!, ry!, 12), { w: 0.8, seed: 3210 + i }));
	return {
		paper: shape(tub),
		inner: shape(inner),
		hatch: hatch(inner, 0.7, 2, 3201, { cluster: 3, skip: 0.1 }),
		ink: outline(tub, { w: 1.5, heavy: 1.2, seed: 3202 }) + outline(inner, { w: 0.9, seed: 3203 }) + lumps.join('') + [-12, 12].map((x, i) => stroke([[x, -18], [x, 18]], { w: 1.6, seed: 3220 + i, over: 0.1 })).join(''),
	};
}

/** The cart's ride for each route, as a plain path for CSS offset-path. */
function rides() {
	const out = {} as Record<Route, string>;
	for (const route of ROUTES) {
		const pts: P[] = [];
		for (const name of RUNS[route]) {
			const raw = SEGMENTS[name]!;
			const run = raw.length > 2 ? raw : curve(raw, 6);
			pts.push(...(pts.length ? run.slice(1) : run));
		}
		const last = pts.at(-1)!;
		const before = pts.at(-2)!;
		const l = Math.hypot(last[0] - before[0], last[1] - before[1]);
		pts[pts.length - 1] = [last[0] - ((last[0] - before[0]) / l) * 24, last[1] - ((last[1] - before[1]) / l) * 24];
		pts[0] = [44, Y];
		out[route] = shape(pts, false);
	}
	return out;
}

function pileArt(route: Route) {
	const [cx, cy] = DESTINATIONS[route];
	const pieces: P[][] =
		route === 'gold'
			? [ellipse(cx - 12, cy, 9, 7, 12), ellipse(cx + 6, cy - 4, 10, 8, 12), ellipse(cx + 2, cy + 9, 8, 6, 12), ellipse(cx + 16, cy + 6, 6, 5, 10)]
			: route === 'gems'
				? [[[cx - 12, cy - 12], [cx - 4, cy], [cx - 12, cy + 10], [cx - 20, cy]], [[cx + 6, cy - 14], [cx + 15, cy - 2], [cx + 6, cy + 8], [cx - 3, cy - 2]], [[cx + 2, cy + 6], [cx + 9, cy + 15], [cx + 2, cy + 22], [cx - 5, cy + 15]]]
				: [curve([[cx - 16, cy - 2], [cx - 10, cy - 13], [cx + 2, cy - 10], [cx + 2, cy + 2], [cx - 10, cy + 6], [cx - 16, cy - 2]], 3), curve([[cx + 2, cy - 18], [cx + 14, cy - 20], [cx + 18, cy - 8], [cx + 6, cy - 4], [cx + 2, cy - 18]], 3), curve([[cx + 4, cy + 4], [cx + 16, cy], [cx + 20, cy + 12], [cx + 8, cy + 16], [cx + 4, cy + 4]], 3)];
	const label: P = route === 'rocks' ? [cx - 4, cy + 44] : [cx, cy + 46];
	return {
		paper: pieces.map((p) => shape(p)).join(''),
		wash: wash(pieces.flat(), 3300 + route.length, 4, 3),
		ink: pieces.map((p, i) => outline(p, { w: 1.1, heavy: 0.8, seed: 3310 + route.length * 10 + i })).join(''),
		pencil: pieces.map((p) => shape(p)).join(''),
		label: pt(label),
	};
}

/** The lever beside each set of points, and the points' moving blade either way. */
function leverArt(x: number, seed: number) {
	const base = box(x - 28, Y - 52, x + 28, Y - 40, 3);
	const knob = ellipse(0, 0, 9, 9, 16);
	const blade = (diverge: boolean): P[] => (diverge ? [[x - 2, Y + GAUGE - 1], [x + 30, Y + GAUGE + 7]] : [[x - 2, Y + GAUGE - 1], [x + 30, Y + GAUGE - 1]]);
	return {
		base: shape(base),
		baseInk: outline(base, { w: 1.1, heavy: 0.8, seed }) + stroke([[x - 20, Y - 46], [x + 20, Y - 46]], { w: 0.7, seed: seed + 1, over: 0.2 }),
		rod: (thrown: boolean) => stroke([[x + (thrown ? 18 : -18), Y - 46], [x, Y - 22]], { w: 1.4, seed: seed + (thrown ? 3 : 2), over: 0.2 }),
		normal: { blade: stroke(blade(false), { w: 1.6, seed: seed + 4, over: 0.2 }), at: pt([x - 18, Y - 46]) },
		thrown: { blade: stroke(blade(true), { w: 1.6, seed: seed + 5, over: 0.2 }), at: pt([x + 18, Y - 46]) },
		knob: { paper: shape(knob), wash: wash(knob, seed + 6, 1.2, 1), ink: outline(knob, { w: 1.1, heavy: 0.8, seed: seed + 7 }) },
		hit: shape(box(x - 40, Y - 66, x + 40, Y - 26)),
		hint: line(curve([[x - 16, Y - 64], [x, Y - 70], [x + 16, Y - 64]], 4), { w: 0.9, seed: seed + 8, over: 0.3 }) + stroke([[x + 9, Y - 70], [x + 16, Y - 64], [x + 8, Y - 61]], { w: 0.9, seed: seed + 9, over: 0.2 }),
	};
}

function leversArt() {
	return [SW1, SW2].map((x, i) => {
		const l = leverArt(x, 3400 + i * 20);
		return { key: 'lever' + i, index: i, base: l.base, baseInk: l.baseInk, normal: { ...l.normal, rod: l.rod(false) }, thrown: { ...l.thrown, rod: l.rod(true) }, knob: l.knob, hit: l.hit, hint: l.hint };
	});
}

/** The whole figure, frozen into mine.art.ts. */
export function drawing() {
	return {
		width: at(W),
		height: at(H),
		runs: RUNS,
		track: trackArt(),
		rides: rides(),
		cart: cartArt(),
		piles: { gold: pileArt('gold'), gems: pileArt('gems'), rocks: pileArt('rocks') },
		levers: leversArt(),
	};
}
