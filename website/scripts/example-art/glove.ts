// The armoured glove and its gems for the Set example; run from website/ with `node scripts/example-art/glove.ts`.
// Drawn back to front, each piece filled so the plates in front hide the ones behind.
import { write } from './kit.ts';
import { clipTo, hatch, line, outline, pathOf, pool, wash } from '../../components/figures/ink/ink.ts';
import type { P } from '../../components/figures/ink/ink.ts';
import { ellipse, jitter } from '../../components/figures/ink/desk.ts';

// The canvas, cropped to the drawing.
const VIEW = [22, 20, 246, 292] as const;
const TILT = -7;
const PIVOT: P = [124, 170];

let seed = 701;
const next = () => seed++;
const rad = (deg: number) => (deg * Math.PI) / 180;
const centre = (poly: P[]): P => [poly.reduce((s, p) => s + p[0], 0) / poly.length, poly.reduce((s, p) => s + p[1], 0) / poly.length];
const box = (poly: P[]) => ({ x1: Math.max(...poly.map((p) => p[0])), y1: Math.max(...poly.map((p) => p[1])) });
// A clip of a degenerate plate can spike far outside it; keep the result inside the plate's box.
const inside = (shape: P[], poly: P[]): P[] => {
	const xs = poly.map((p) => p[0]);
	const ys = poly.map((p) => p[1]);
	const [x0, x1, y0, y1] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
	return shape.map(([x, y]) => [Math.min(x1, Math.max(x0, x)), Math.min(y1, Math.max(y0, y))]);
};

interface Piece {
	w?: number;
	gold?: boolean;
	convex?: boolean;
	shade?: [P[], number, number?][];
	marks?: [P[], number][];
	dots?: P[];
	hole?: [number, number, number, number];
}

const layers: string[] = [];

function piece(poly: P[], o: Piece = {}) {
	const { w = 1.7, gold = true, convex = true } = o;
	let out = `<path class="f" d="${pathOf(poly, true)}"/>`;
	if (gold) {
		const { x1, y1 } = box(poly);
		const lit = convex ? inside(clipTo(poly.map(([x, y]) => [x + 2.6, y + 2.2] as P), poly), poly) : poly;
		out += `<path class="g" d="${wash(lit, next(), 0.2, 1.4)}"/>`;
		const deep = pool(poly, [x1, y1], 0.5);
		out += `<path class="p" d="${wash(convex ? inside(clipTo(deep, poly), poly) : deep, next(), 0.3, 1.8)}"/>`;
	}
	let hatches = '';
	for (const [area, angle, gap] of o.shade ?? []) hatches += hatch(area, angle, gap ?? 2.2, next(), { cluster: 4, skip: 0.18, trim: 0.45 });
	if (o.hole) {
		const [x, y, rx, ry] = o.hole;
		const cavity = ellipse(x, y, rx, ry, 22);
		out += `<path class="c" d="${pathOf(cavity, true)}"/>`;
		hatches += hatch(cavity, -0.8, 1.3, next(), { cluster: 5, skip: 0.05 }) + hatch(cavity, 0.75, 1.6, next(), { cluster: 5, skip: 0.1 });
	}
	if (hatches) out += `<path class="h" d="${hatches}"/>`;
	let ink = outline(jitter(poly, next(), 0.5), { w, heavy: 1.3, centre: centre(poly), seed: next(), over: 1 });
	for (const [points, width] of o.marks ?? []) ink += line(points, { w: width, seed: next(), over: 1 });
	for (const [x, y] of o.dots ?? []) ink += pathOf(jitter(ellipse(x, y, 1.6, 1.7, 10), next(), 0.2), true);
	if (o.hole) {
		const [x, y, rx, ry] = o.hole;
		ink += outline(ellipse(x, y, rx, ry, 26), { w: 1.2, heavy: 0.6, centre: [x, y - 6], seed: next(), over: 0.5 });
	}
	layers.push(`<g>${out}<path class="i" d="${ink}"/></g>`);
}

// Points along an axis from `base`, `deg` from upright: u along it, v across it.
const axis = (base: P, deg: number) => (u: number, v: number): P => [base[0] + Math.sin(rad(deg)) * u + Math.cos(rad(deg)) * v, base[1] - Math.cos(rad(deg)) * u + Math.sin(rad(deg)) * v];

// An arched edge across the axis at u, bulging `bulge` toward the tip.
const edge = (at: (u: number, v: number) => P, u: number, half: number, bulge: number, steps = 8): P[] =>
	Array.from({ length: steps + 1 }, (_, i) => {
		const v = -half + (2 * half * i) / steps;
		return at(u + bulge * (1 - (v / half) ** 2), v);
	});

// A plated digit: plates from the tip back, each overlapping the one beyond it.
function digit(base: P, deg: number, len: number, width: number, cuts: number[]) {
	const at = axis(base, deg);
	const half = (u: number) => (width / 2) * (1 - (u / len) * 0.16);
	const plates = cuts.length + 1;
	for (let k = plates - 1; k >= 0; k--) {
		const u0 = k === 0 ? 0 : cuts[k - 1]! - 3;
		const u1 = k === plates - 1 ? len : cuts[k]!;
		const h0 = half(u0);
		const h1 = half(u1);
		const top: P[] =
			k === plates - 1
				? [at(u1 - 5, -h1), at(u1 - 1, -h1 * 0.7), at(u1, -h1 * 0.3), at(u1, h1 * 0.3), at(u1 - 1, h1 * 0.7), at(u1 - 5, h1)]
				: edge(at, u1, h1, 4);
		const poly: P[] = [at(u0, -h0), ...top, at(u0, h0)];
		const shade: [P[], number, number?][] = [[[at(u0, h0 * 0.35), at(u1 - 2, h1 * 0.35), at(u1 - 2, h1), at(u0, h0)], -0.9, 2.3]];
		if (k > 0) shade.push([[at(u0 + 3, -h0), at(u0 + 9, -h0), at(u0 + 9, h0), at(u0 + 3, h0)], 0.5, 1.4]);
		const marks: [P[], number][] = [[edge(at, u1 - 6, h1 * 0.72, 3.2, 6), 0.7]];
		if (k === plates - 1) marks[0] = [[at(u0 + 6, 0), at(u1 - 7, 0)], 0.7];
		piece(poly, { w: 1.6, shade, marks, dots: k === 0 ? [] : [at(u0 + 6, -h0 + 3.5), at(u0 + 6, h0 - 3.5)] });
	}
	return at;
}

// A bezel: a raised ring with four prongs round a dark socket.
function bezel(x: number, y: number, rx: number, ry: number) {
	const rim = ellipse(x, y, rx + 3.6, ry + 3.6, 24);
	const prongs: P[] = [45, 135, 225, 315].map((a) => [x + Math.cos(rad(a)) * (rx + 3.8), y + Math.sin(rad(a)) * (ry + 3.8)]);
	piece(rim, {
		w: 1.5,
		hole: [x, y, rx, ry],
		dots: prongs,
		shade: [[ellipse(x + 3, y + 3, rx + 3.6, ry + 3.6, 16).filter(([px, py]) => px + py > x + y), -0.9, 1.6]],
	});
}

interface Pose {
	/** The thumb's angle from upright and its length. */
	thumb: [number, number];
	/** Per finger, little to index: how much of its length shows, and an extra lean. */
	curl: number[];
	lean: number[];
	/** The thumb drawn over the fingers, its tip pressed to the middle finger. */
	pinch?: boolean;
	/** Short ink strokes where the finger snapped. */
	burst?: boolean;
}

const REST: Pose = { thumb: [56, 74], curl: [1, 1, 1, 1], lean: [0, 0, 0, 0] };

function glove(pose: Pose = REST, gems = '') {
	layers.length = 0;
	seed = 701;

	// The cuff, banded, flaring to a rolled rim.
	const bands: [number, number, number, number][] = [
		[204, 238, 46, 56],
		[232, 262, 57, 68],
		[256, 290, 69, 82],
	];
	for (const [y0, y1, h0, h1] of bands) {
		const top: P[] = Array.from({ length: 9 }, (_, i) => [124 - h0 + (2 * h0 * i) / 8, y0 + 4 * Math.sin((i / 8) * Math.PI)]);
		const bottom: P[] = Array.from({ length: 9 }, (_, i) => [124 + h1 - (2 * h1 * i) / 8, y1 + 6 * Math.sin((i / 8) * Math.PI)]);
		const poly = [...top, ...bottom];
		const inner: P[] = Array.from({ length: 9 }, (_, i) => [124 - h1 + 6 + (2 * (h1 - 6) * i) / 8, y1 - 6 + 5 * Math.sin((i / 8) * Math.PI)]);
		piece(poly, {
			w: 1.9,
			marks: [[inner, 0.8]],
			dots: [-0.62, -0.2, 0.2, 0.62].map((t) => [124 + (t * (h0 + h1)) / 2, (y0 + y1) / 2 + 4]),
			shade: [
				[[[124 + h0 * 0.45, y0], [124 + h0, y0], [124 + h1, y1], [124 + h1 * 0.5, y1 + 4]], -0.9, 2.1],
				[[[124 + h0 * 0.75, y0 + 2], [124 + h0, y0], [124 + h1, y1], [124 + h1 * 0.82, y1 + 2]], 0.7, 1.7],
				[[[124 - h0, y0], [124 + h0, y0], [124 + h0, y0 + 7], [124 - h0, y0 + 7]], 0.4, 1.5],
			],
		});
	}

	// The thumb's root: a plate from under the guard's end to the thumb, so the thumb grows out of the hand.
	// Its own seed, so adding it leaves every other stroke as it was.
	const order = seed;
	seed = 9001;
	const root: P[] = [[172, 134], [188, 136], [200, 148], [209, 166], [204, 186], [190, 200], [174, 206], [164, 170]];
	piece(root, {
		w: 1.9,
		marks: [[[[192, 150], [200, 166], [198, 188]], 0.7]],
		dots: [[204, 172]],
		shade: [
			[[[184, 138], [200, 148], [209, 166], [204, 186], [194, 196], [194, 160]], -0.9, 2],
			[[[184, 150], [196, 152], [206, 168], [198, 172], [186, 168]], 0.7, 1.4],
			[[[184, 192], [202, 186], [192, 200], [178, 205]], 0.7, 1.5],
		],
	});
	seed = order;

	// The thumb, from the side of the palm, its own plates and bezel.
	const [thumbDeg, thumbLen] = pose.thumb;
	let thumb = axis([182, 190], thumbDeg);
	const setGem = (name: string, [x, y]: P) => {
		const [w, h] = name === 'yellow' ? [33.2, 40.6] : [23.1, 28.3];
		const inner = gem(...GEMS[name]!, name === 'yellow').replace(/^<svg[^>]*>|<\/svg>$/g, '');
		layers.push(`<svg x="${x - w / 2}" y="${y - h / 2}" width="${w}" height="${h}" viewBox="2 2 36 44">${inner}</svg>`);
	};
	const drawThumb = () => {
		thumb = digit([182, 190], thumbDeg, thumbLen, 34, [(34 * thumbLen) / 74, (56 * thumbLen) / 74]);
		bezel(...thumb(22, 1), 7, 8.5);
		if (gems) setGem('green', thumb(22, 1));
	};
	if (!pose.pinch) drawThumb();

	// Four fingers, little to index, each three plates.
	const fingers: [number, number, number, number][] = [
		[82, 64, 23, -9],
		[106, 86, 26, -3],
		[131, 96, 27, 2],
		[156, 84, 26, 8],
	];
	fingers.forEach(([x, full, width, deg], i) => {
		const len = full * pose.curl[i]!;
		digit([x, 136], deg + pose.lean[i]!, len, width, [len * 0.36, len * 0.66]);
	});

	// The back of the hand: a domed plate with engraving round the centre setting.
	const hand: P[] = [[64, 128], [94, 123], [124, 121], [156, 123], [186, 129], [189, 166], [179, 199], [152, 215], [98, 215], [72, 200], [61, 166]];
	piece(hand, {
		w: 2.1,
		marks: [
			[[[78, 205], [70, 170], [76, 145]], 0.7],
			[[[172, 205], [180, 170], [175, 145]], 0.9],
			[[[96, 150], [88, 166], [94, 184], [104, 190], [100, 180]], 0.8],
			[[[154, 150], [162, 166], [156, 184], [146, 190], [150, 180]], 0.8],
			[[[100, 206], [124, 212], [150, 206]], 0.7],
		],
		dots: [[74, 140], [176, 140], [84, 200], [166, 200]],
		shade: [
			[[[158, 140], [188, 136], [189, 166], [179, 199], [152, 215], [150, 196], [164, 170]], -0.9, 2.2],
			[[[172, 150], [188, 146], [184, 190], [166, 206]], 0.75, 1.8],
			[[[64, 128], [186, 129], [186, 146], [64, 146]], 0.35, 1.5],
		],
	});

	// The ornate setting for the big centre stone.
	const star: P[] = Array.from({ length: 16 }, (_, i) => {
		const r = i % 2 ? 22 : 29;
		const a = rad(i * 22.5 - 90);
		return [125 + Math.cos(a) * r * 0.92, 172 + Math.sin(a) * r * 1.08];
	});
	piece(star, { w: 1.6, convex: false, shade: [[star.filter(([x, y]) => x + y > 125 + 172), -0.9, 1.8]] });
	bezel(125, 172, 13, 16);

	// The knuckle guard, a thick arched band the four stones sit in.
	const arch = (y: number, lift: number, from: number, to: number): P[] =>
		Array.from({ length: 13 }, (_, i) => {
			const x = from + ((to - from) * i) / 12;
			return [x, y - lift * (1 - ((x - 124) / 66) ** 2)];
		});
	const guard: P[] = [...arch(126, 17, 58, 190), ...arch(152, 15, 192, 56)];
	piece(guard, {
		w: 2.1,
		convex: false,
		marks: [[arch(131, 16, 64, 184), 0.7], [arch(146, 15, 66, 182), 0.6]],
		dots: [[66, 138], [94, 127], [118, 123], [143, 124], [168, 129], [184, 140]],
		shade: [
			[[...arch(144, 15, 60, 190), ...arch(153, 15, 190, 58)], 0.4, 1.6],
			[[[166, 124], [192, 124], [192, 150], [166, 146]], -0.9, 2],
		],
	});
	const knuckles: P[] = [82, 107, 131, 156].map((x) => [x, 139 - 16 * (1 - ((x - 124) / 66) ** 2)]);
	for (const [x, y] of knuckles) bezel(x, y, 7.5, 9);
	if (gems) for (const [name, at] of [['orange', 0], ['red', 1], ['blue', 2], ['purple', 3]] as const) setGem(name, knuckles[at]!);
	if (gems) setGem('yellow', [125, 172]);
	// The pinch folds the thumb across in front, its tip on the middle finger.
	if (pose.pinch) drawThumb();

	const sockets = { orange: knuckles[0]!, red: knuckles[1]!, blue: knuckles[2]!, purple: knuckles[3]!, green: thumb(22, 1), yellow: [125, 172] as P };

	if (pose.burst) {
		let ink = '';
		for (const [a, r0, r1] of [[-140, 12, 28], [-105, 13, 34], [-70, 12, 32], [-35, 12, 28], [0, 12, 24]] as const)
			ink += line([[194 + Math.cos(rad(a)) * r0, 112 + Math.sin(rad(a)) * r0], [194 + Math.cos(rad(a)) * r1, 112 + Math.sin(rad(a)) * r1]], { w: 2.4, seed: 9200 + a, over: 0.5 });
		// The burst is on the page, not the gold, so it follows the page's ink.
		layers.push(`<path class="b" d="${ink}"/>`);
	}
	if (pose !== REST) return frame();

	const turned = Object.fromEntries(
		Object.entries(sockets).map(([name, [x, y]]) => {
			const a = rad(TILT);
			const dx = x - PIVOT[0];
			const dy = y - PIVOT[1];
			const tx = PIVOT[0] + dx * Math.cos(a) - dy * Math.sin(a);
			const ty = PIVOT[1] + dx * Math.sin(a) + dy * Math.cos(a);
			return [name, `left: ${(((tx - VIEW[0]) / VIEW[2]) * 100).toFixed(1)}%; top: ${(((ty - VIEW[1]) / VIEW[3]) * 100).toFixed(1)}%`];
		}),
	);
	console.log(turned);
	return frame();
}

function frame() {
	// Light and dark alike: the gold is an accent surface, so its ink stays dark on it.
	return (
		`<svg xmlns="http://www.w3.org/2000/svg" viewBox="${VIEW.join(' ')}">` +
		'<style>.f{fill:#fbf3df}.g{fill:#eabb4c;opacity:.88}.p{fill:#a9701a;opacity:.42}.c{fill:#3a3126}' +
		'.h{fill:none;stroke:#2d2a24;stroke-width:.65;stroke-linecap:round;opacity:.8}.i,.b{fill:#2d2a24}' +
		'@media(prefers-color-scheme:dark){.b{fill:#ebe2cc}}</style>' +
		`<g transform="rotate(${TILT} ${PIVOT[0]} ${PIVOT[1]})">${layers.join('')}</g></svg>`
	);
}

// A cut stone: crown facets round a table, a dark lower edge, a sharp highlight.
function gem(base: string, deep: string, light: string, big: boolean) {
	seed = 401;
	const [rx, ry] = big ? [16, 19] : [13.5, 16.5];
	const cx = 20;
	const cy = 24;
	const girdle = ellipse(cx, cy, rx, ry, 16);
	const table = Array.from({ length: 8 }, (_, i) => {
		const a = rad(i * 45 + 22.5);
		return [cx + Math.cos(a) * rx * 0.46, cy - 2 + Math.sin(a) * ry * 0.42] as P;
	});
	const lower = pool(girdle, [cx + 2, cy + ry], 0.5);
	const fill = (poly: P[], colour: string, opacity = 1) => `<path fill="${colour}" opacity="${opacity}" d="${pathOf(poly, true)}"/>`;
	let out = fill(girdle, base) + fill(lower, deep, 0.45) + fill(pool(girdle, [cx + rx, cy + ry * 0.6], 0.35), deep, 0.45) + fill(table, light, 0.7);
	const rim = (deg: number): P => [cx + Math.cos(rad(deg)) * rx * 0.97, cy + Math.sin(rad(deg)) * ry * 0.97];
	const cuts = table.map((p, i) => `M${p.join(' ')}L${rim(i * 45 + 22.5).join(' ')}M${p.join(' ')}L${rim(i * 45 + 45).join(' ')}`).join('');
	out += `<path fill="none" stroke="${deep}" stroke-width=".55" stroke-linejoin="round" d="${cuts}${pathOf(table, true)}"/>`;
	out += `<path fill="#fff" d="${pathOf([[cx - rx * 0.3, cy - ry * 0.36], [cx - rx * 0.05, cy - ry * 0.4], [cx - rx * 0.18, cy - ry * 0.18], [cx - rx * 0.38, cy - ry * 0.14]], true)}"/>`;
	out += `<path fill="#fff" opacity=".8" d="${pathOf(ellipse(cx - rx * 0.62, cy - ry * 0.5, 1, 1.2, 8), true)}"/>`;
	out += `<path fill="#2d2a24" d="${outline(jitter(girdle, next(), 0.25), { w: 1.25, heavy: 0.9, centre: [cx, cy - 4], seed: next(), over: 0.5 })}"/>`;
	return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="2 2 36 44">${out}</svg>`;
}

const GEMS: Record<string, [string, string, string]> = {
	purple: ['#9b5de5', '#4b2580', '#e0c8ff'],
	blue: ['#3e7bfa', '#163584', '#b5d0ff'],
	red: ['#e5484d', '#7d1424', '#ffb3b5'],
	orange: ['#f5892a', '#8e4106', '#ffd0a0'],
	green: ['#36b866', '#0f5a33', '#aef0c6'],
	yellow: ['#ffd23f', '#a35c00', '#fff6c4'],
};

write('glove', glove());
// Trial: the glove snaps its fingers before the gems go. Delete these two lines (and drag.snap) to drop it.
write('glove-snap-1', glove({ thumb: [-8, 100], curl: [0.8, 0.78, 0.6, 0.85], lean: [6, 10, 25, 14], pinch: true }, 'all'));
write('glove-snap-2', glove({ thumb: [84, 74], curl: [0.86, 0.84, 0.42, 0.98], lean: [-2, -2, 0, -4], burst: true }, 'all'));
for (const [name, [base, deep, light]] of Object.entries(GEMS)) write(`glove-gem-${name}`, gem(base, deep, light, name === 'yellow'));
