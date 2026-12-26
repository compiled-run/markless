// A table lamp, a mug and the mug's shadow, seen from a little above: the lamp's place is the state, the shadow is worked out from it.
import { ellipse, jitter } from '../../ink/desk.ts';
import { hatch, hull, line, outline, pathOf, r1, resample, stroke, wash } from '../../ink/ink.ts';
import type { P } from '../../ink/ink.ts';
import { BULB, MUG, STOPS } from './model.ts';

export const WIDTH = 560;
export const HEIGHT = 312;
const ORIGIN: P = [280, 244];
const SIN = Math.sin((50 * Math.PI) / 180);
const COS = Math.cos((50 * Math.PI) / 180);
type Point3 = [number, number, number];

/** Straight-on from 50° above, without perspective, so the lamp is one drawing that slides along the table. */
const proj = ([x, y, z]: Point3): P => [ORIGIN[0] + x, ORIGIN[1] - y * SIN - z * COS];
const ring = (r: number, z: number, n = 40, from = 0, to = Math.PI * 2): Point3[] =>
	Array.from({ length: n }, (_, i) => {
		const a = from + ((to - from) * i) / (n - 1);
		return [Math.cos(a) * r, Math.sin(a) * r, z];
	});

/** The handle: a band bent out from the mug's right side, as an outer and an inner run. */
const handle = (grow: number): Point3[] =>
	Array.from({ length: 18 }, (_, i) => {
		const a = -Math.PI / 2 + (Math.PI * i) / 17;
		return [MUG.r - 4 + Math.cos(a) * (18 + grow), 0, 42 - Math.sin(a) * (24 + grow)];
	});

function mugArt() {
	const { r, h } = MUG;
	const top = ring(r, h).map(proj);
	const inner = ring(r - 4, h).map(proj);
	const front = ring(r, 0, 24, Math.PI, Math.PI * 2).map(proj);
	const tea = ring(r - 5, h - 12, 40).map(proj);
	const side = [...front, ...ring(r, h, 24, 0, Math.PI).map(proj)];
	const outer = handle(5).map(proj);
	const innerHandle = handle(-5).map(proj);
	const band = (from: number, to: number): P[] => [...ring(r, 0, 10, from, to).map(proj), ...ring(r, h, 10, to, from).map(proj)];
	return {
		body: pathOf(side, true),
		handle: pathOf([...outer, ...innerHandle.slice().reverse()], true),
		rim: pathOf(top, true),
		tea: pathOf(tea, true),
		teaHatch: hatch(tea, -0.2, 1.8, 8105, { cluster: 4, skip: 0.1 }),
		shade: hatch(band(Math.PI * 1.8, Math.PI * 2), 1.4, 2.4, 8106, { cluster: 4, skip: 0.2, trim: 0.3 }) + hatch(band(Math.PI, Math.PI * 1.14), 1.7, 2.8, 8110, { cluster: 3, skip: 0.3, trim: 0.3 }),
		ink:
			line([proj([-r, 0, h]), proj([-r, 0, 0])], { w: 1.6, heavy: 1, seed: 8101 }) +
			line([proj([r, 0, h]), proj([r, 0, 0])], { w: 2, heavy: 1.2, seed: 8102 }) +
			line(front, { w: 2, heavy: 1.4, seed: 8103 }) +
			outline(top, { w: 1.5, heavy: 0.8, seed: 8104 }) +
			outline(inner, { w: 0.7, seed: 8107 }) +
			line(outer, { w: 1.6, heavy: 1, seed: 8108 }) +
			line(innerHandle, { w: 1, seed: 8109 }),
	};
}

/** The lamp as one drawing around its base point; the figure slides it from stop to stop. */
function lampArt() {
	const base = ellipse(0, 0, 34, 34 * SIN, 36);
	const baseTop = ellipse(0, -8, 30, 30 * SIN, 36);
	const plinth: P[] = [...ellipse(0, 0, 34, 34 * SIN, 36).filter(([, y]) => y >= 0), [-34, -8], ...ellipse(0, -8, 30, 30 * SIN, 36).filter(([, y]) => y <= 0).reverse(), [34, -8]];
	const [, bulbY] = proj([0, BULB.y, BULB.z]);
	const [, baseY] = proj([0, BULB.y, 0]);
	const lift = bulbY - baseY;
	const shadeTop = lift - 34;
	const shadeBottom = lift + 8;
	const lampshade = jitter(resample([[-17, shadeTop], [17, shadeTop], [42, shadeBottom], [0, shadeBottom + 8], [-42, shadeBottom]], 5, true), 8201, 0.6);
	const hem = ellipse(0, shadeBottom, 42, 9, 36);
	const pole: P[] = [[-3.5, -10], [-3.5, shadeBottom - 2], [3.5, shadeBottom - 2], [3.5, -10]];
	const switchKnob = ellipse(7, -20, 3, 3, 10);
	return {
		base: pathOf(resample(base, 4, true), true),
		plinth: pathOf(plinth, true),
		baseTop: pathOf(baseTop, true),
		grip: pathOf(ellipse(0, -8, 28, 28 * SIN - 1, 36), true),
		shade: pathOf(lampshade, true),
		shadeHatch: hatch(lampshade.filter(([x]) => x > -6), 1.25, 2.2, 8203, { cluster: 4, skip: 0.12, trim: 0.3 }),
		glow: wash(ellipse(0, shadeBottom + 4, 26, 7, 24), 8204, 2, 2),
		pole: pathOf(pole, true),
		ink:
			outline(lampshade, { w: 1.7, heavy: 1.3, seed: 8205 }) +
			line(hem.filter(([, y]) => y >= shadeBottom), { w: 0.9, seed: 8206 }) +
			line([[-3.5, -10], [-3.5, shadeBottom - 4]], { w: 1.2, seed: 8207, over: 0.3 }) +
			line([[3.5, -10], [3.5, shadeBottom - 4]], { w: 1.6, heavy: 1, seed: 8208, over: 0.3 }) +
			outline(base, { w: 1.7, heavy: 1.4, seed: 8209 }) +
			outline(baseTop, { w: 1, seed: 8210 }) +
			line([[-34, 0], [-34, -8]], { w: 1.2, seed: 8211, over: 0.2 }) +
			line([[34, 0], [34, -8]], { w: 1.4, seed: 8212, over: 0.2 }) +
			outline(switchKnob, { w: 0.8, seed: 8213 }),
		halo: outline(ellipse(0, (shadeTop + shadeBottom) / 2, 62, 40, 40), { w: 1.6, seed: 8214 }),
		bulbY: r1(lift + 4),
	};
}

/** Where the lamp's base stands for each stop, and the mug's shadow cast from that lamp's bulb. */
function stopArt() {
	const { r, h } = MUG;
	return STOPS.map((x, i) => {
		const bulb: Point3 = [x, BULB.y, BULB.z];
		const onTable = ([px, py, pz]: Point3): Point3 => {
			const t = bulb[2] / (bulb[2] - pz);
			return [bulb[0] + (px - bulb[0]) * t, bulb[1] + (py - bulb[1]) * t, 0];
		};
		const cast = hull([...ring(r, 0, 32), ...ring(r, h, 32)].map(onTable).map(proj));
		const band = [...handle(5), ...handle(-5).reverse()].map(onTable).map(proj);
		const contact = ring(r + 3, 0, 40).map(proj);
		const core = hull([...ring(r, 0, 24), ...ring(r, h * 0.35, 24)].map(onTable).map(proj));
		return {
			at: proj([x, BULB.y, 0]),
			shade: pathOf(cast, true) + pathOf(band, true),
			hatch: hatch(cast, x <= 0 ? 0.5 : 2.6, 2.6, 8300 + i, { cluster: 5, skip: 0.12, trim: 0.15 }) + hatch(band, 0.5, 2, 8320 + i, { cluster: 3, skip: 0.1 }),
			cross: hatch(core, x <= 0 ? 2.2 : 0.9, 2.2, 8340 + i, { cluster: 4, skip: 0.2 }) + hatch(contact.filter(([, y]) => y > ORIGIN[1] - 4), 0.1, 1.4, 8360 + i, { cluster: 3 }),
			edge: line(resample(cast, 6, true), { w: 0.5, seed: 8380 + i, over: 0.3, wobble: 0.4 }),
		};
	});
}

/** The rest-state hint in pencil: a short left-and-right arrow under the lamp's base. */
function hintArt() {
	const y = 30;
	const head = (tip: P, dir: number) => stroke([[tip[0] - dir * 7, tip[1] - 6], tip, [tip[0] - dir * 7, tip[1] + 6]], { w: 1.1, seed: 8401 + dir, over: 0.4 });
	return line([[-26, y], [26, y + 1]], { w: 1.1, seed: 8400, over: 0.5 }) + head([-26, y], -1) + head([26, y + 1], 1);
}

/** The whole figure, frozen into lamp.art.ts. */
export function drawing() {
	return { width: WIDTH, height: HEIGHT, mug: mugArt(), lamp: lampArt(), cast: stopArt(), hint: hintArt() };
}
