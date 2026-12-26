// Design choices "what it costs" take 1: a huge cleaver of a sword on an inspection stand, drawn from a 3D model at 24 turns of 15°.
// Run from website/: node --experimental-strip-types scripts/example-art/design2-costs-blade.ts
import { draw, loop, shade, sheet, write } from './kit.ts';
import type { Sheet } from './kit.ts';
import { ellipse } from '../../components/figures/ink/desk.ts';
import type { P } from '../../components/figures/ink/ink.ts';
import { finish, frames, part } from './shared-kit.ts';
import { fill } from './shared-god-kit.ts';

type V = [number, number, number];
type Face = { pts: V[]; colour: [string, string, string]; kind?: 'grip' | 'flat' | 'edge' };

const W = 150;
const H = 320;
const FRAMES = 24;
const TILT = (16 * Math.PI) / 180;
const IRON: Face['colour'] = ['#5f6670', '#868e98', '#b3bac2'];
const EDGE: Face['colour'] = ['#b0574c', '#d9776a', '#f0a092'];
const GUARD: Face['colour'] = ['#575c63', '#7b8088', '#a4a9b0'];
const LEATHER: Face['colour'] = ['#86583a', '#a87650', '#cf9f78'];

// The blade, from its chisel tip (y 8) to the guard (y 190): spine on the left, a jagged cutting edge on the right.
const chips = [[44, 5, 7], [83, 7, 9], [118, 4, 6], [146, 8, 10], [171, 5, 7]];
const edgeX = (y: number) => chips.reduce((x, [at, depth, half]) => Math.min(x, 22 - Math.max(0, depth * (1 - Math.abs(y - at) / half))), 22);
const leftX = (y: number) => (y >= 22 ? -19 : -19 + ((22 - y) * 41) / 14);
const rows = [...new Set([8, 10, 13, 16, 19, 22, ...Array.from({ length: 22 }, (_, k) => 22 + k * 8), ...chips.flatMap(([at, , half]) => [at - half, at, at + half])])]
	.filter((y) => y >= 8 && y <= 190)
	.sort((a, b) => a - b);
const T = 4;
const bevelX = (y: number) => Math.max(leftX(y), edgeX(y) - 9);

function blade(): Face[] {
	const faces: Face[] = [];
	for (const side of [1, -1]) {
		const flat: V[] = [...rows.map((y): V => [leftX(y), y, side * T]), ...[...rows].reverse().map((y): V => [bevelX(y), y, side * T])];
		faces.push({ pts: side > 0 ? flat.reverse() : flat, colour: IRON, kind: 'flat' });
		const edge: V[] = [...rows.map((y): V => [bevelX(y), y, side * T]), ...[...rows].reverse().map((y): V => [edgeX(y), y, 0])];
		faces.push({ pts: side > 0 ? edge.reverse() : edge, colour: EDGE, kind: 'edge' });
	}
	const cut = rows.filter((y) => y <= 22);
	faces.push({ pts: [...cut.map((y): V => [leftX(y), y, T]), ...[...cut].reverse().map((y): V => [leftX(y), y, -T])], colour: IRON });
	faces.push({ pts: [[-19, 22, T], [-19, 190, T], [-19, 190, -T], [-19, 22, -T]], colour: IRON });
	return faces;
}

/** A box from (x0, y0, z0) to (x1, y1, z1), as its six faces. */
function cuboid(x0: number, y0: number, z0: number, x1: number, y1: number, z1: number, colour: Face['colour'], kind?: Face['kind']): Face[] {
	return [
		[[x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1]],
		[[x1, y0, z0], [x0, y0, z0], [x0, y1, z0], [x1, y1, z0]],
		[[x0, y0, z0], [x0, y0, z1], [x0, y1, z1], [x0, y1, z0]],
		[[x1, y0, z1], [x1, y0, z0], [x1, y1, z0], [x1, y1, z1]],
		[[x0, y0, z0], [x1, y0, z0], [x1, y0, z1], [x0, y0, z1]],
		[[x0, y1, z1], [x1, y1, z1], [x1, y1, z0], [x0, y1, z0]],
	].map((pts) => ({ pts: pts as V[], colour, kind }));
}

/** An eight-sided prism standing on the y axis, for the round grip. */
function grip(y0: number, y1: number, r: number): Face[] {
	const corner = (k: number): [number, number] => [Math.cos(((k + 0.5) * Math.PI) / 4) * r, Math.sin(((k + 0.5) * Math.PI) / 4) * r];
	return Array.from({ length: 8 }, (_, k) => {
		const [ax, az] = corner(k);
		const [bx, bz] = corner(k + 1);
		return { pts: [[ax, y0, az], [bx, y0, bz], [bx, y1, bz], [ax, y1, az]] as V[], colour: LEATHER, kind: 'grip' as const };
	});
}

const model: Face[] = [
	...blade(),
	...cuboid(-30, 190, -8, 31, 199, 8, GUARD),
	...grip(199, 262, 6.5),
	...cuboid(-10, 262, -10, 10, 274, 10, GUARD),
];

const sub = (a: V, b: V): V => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const cross = (a: V, b: V): V => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const unit = (v: V): V => {
	const n = Math.hypot(...v) || 1;
	return [v[0] / n, v[1] / n, v[2] / n];
};
const LIGHT = unit([-0.55, -0.5, 0.67]);

/** Turns by `spin` about the upright axis, then tips the top toward the viewer; z grows toward the viewer. */
function view([x, y, z]: V, spin: number): V {
	const x1 = x * Math.cos(spin) + z * Math.sin(spin);
	const z1 = -x * Math.sin(spin) + z * Math.cos(spin);
	return [x1, y * Math.cos(TILT) + z1 * Math.sin(TILT), -y * Math.sin(TILT) + z1 * Math.cos(TILT)];
}

/** The face's normal, from its widest corner, pointing out of the model. */
function normal(pts: V[]): V {
	let best: V = [0, 0, 0];
	for (let k = 0; k < pts.length; k++) {
		const n = cross(sub(pts[(k + 1) % pts.length]!, pts[k]!), sub(pts[(k + 2) % pts.length]!, pts[(k + 1) % pts.length]!));
		if (Math.hypot(...n) > Math.hypot(...best)) best = n;
	}
	return unit(best);
}

function frame(s: Sheet, x: number, i: number): string {
	const spin = (i * 15 * Math.PI) / 180;
	const at = ([px, py]: V): P => [x + W / 2 + px, 18 + py];
	const shown = model
		.map((face) => {
			const pts = face.pts.map((p) => view(p, spin));
			const n = normal(pts);
			const depth = pts.reduce((sum, p) => sum + p[2], 0) / pts.length;
			return { face, pts, n, depth };
		})
		.filter(({ n }) => n[2] > 0.02)
		.sort((a, b) => a.depth - b.depth);
	let out = '';
	for (const { face, pts, n } of shown) {
		const lit = n[0] * LIGHT[0] + n[1] * LIGHT[1] + n[2] * LIGHT[2];
		const colour = face.colour[lit > 0.7 ? 2 : lit > 0.3 ? 1 : 0];
		const poly = pts.map(at);
		out += part(s, () => {
			fill(s, poly, colour);
			loop(s, poly, face.kind === 'grip' ? 0.9 : 1.3);
			if (lit < 0.3) shade(s, poly, -0.9, 2.2);
			if (face.kind === 'grip') {
				const [p0, p1, p2, p3] = face.pts as [V, V, V, V];
				const lerp = (a: V, b: V, t: number): V => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
				for (let t = 0.1; t < 0.95; t += 0.11) draw(s, [at(view(lerp(p0, p3, t), spin)), at(view(lerp(p1, p2, t + 0.06), spin))], 0.7);
			}
			if (face.kind === 'flat' && Math.abs(n[2]) > 0.3) {
				for (const [y, from, to] of [[60, -12, 2], [102, -6, 8], [134, -14, -4], [160, -2, 9]] as const) {
					const z = face.pts[0]![2];
					draw(s, [at(view([from, y, z], spin)), at(view([to, y + 3, z], spin))], 0.6);
				}
			}
		});
	}
	return out;
}

write('design2-blade', frames(120501, W, H, FRAMES, frame));

// The stand: a low round plinth with a soft shadow, under the blade's pommel.
{
	const s = sheet(120502);
	const top = ellipse(110, 30, 92, 20, 48);
	const rim = [...ellipse(110, 30, 92, 20, 48).filter(([, y]) => y >= 30), ...ellipse(110, 44, 92, 20, 48).filter(([, y]) => y >= 44).reverse()];
	const marks = part(s, () => {
		fill(s, [...ellipse(110, 44, 92, 20, 48)], '#c9a27a');
		fill(s, top, '#e3c49e');
		loop(s, top, 1.5);
		loop(s, rim.length > 2 ? rim : top, 1.4);
		shade(s, rim, -0.6, 2.4);
		loop(s, ellipse(110, 30, 60, 12, 40), 0.8);
	});
	write('design2-stand', finish(s, '0 0 220 70', [], marks));
}
