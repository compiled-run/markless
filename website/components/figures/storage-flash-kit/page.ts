// The little site every flash figure reloads: a browser window, its page in a day and a night look, the sun/moon switch and a pressable ink button, all in design units at twice the viewBox.
import { arc, at, box, curve, ellipse, hatch, line, outline, shape, stroke } from '../conditionals2/pen.ts';
import type { P } from '../conditionals2/pen.ts';

export type { P };
export { at, box, curve, ellipse, hatch, line, outline, shape, stroke, arc };

export const pen = (w: number, seed: number, heavy = 0) => ({ w, seed, over: 0.6, ...(heavy ? { heavy } : {}) });

/** A hit area in percent of a W by H design canvas. */
export const spotOf = (W: number, H: number, x0: number, y0: number, x1: number, y1: number) => ({
	left: Math.round((x0 / W) * 1000) / 10,
	top: Math.round((y0 / H) * 1000) / 10,
	width: Math.round(((x1 - x0) / W) * 1000) / 10,
	height: Math.round(((y1 - y0) / H) * 1000) / 10,
});

const star = (cx: number, cy: number, r: number): P[] => Array.from({ length: 10 }, (_, i): P => {
	const a = (i / 10) * Math.PI * 2 - Math.PI / 2;
	const k = i % 2 ? r * 0.42 : r;
	return [cx + Math.cos(a) * k, cy + Math.sin(a) * k];
});

function sunAt(cx: number, cy: number, r: number, seed: number) {
	let rays = '';
	for (let i = 0; i < 8; i++) {
		const a = (i / 8) * Math.PI * 2 + 0.2;
		rays += stroke([[cx + Math.cos(a) * r * 1.35, cy + Math.sin(a) * r * 1.35], [cx + Math.cos(a) * r * 1.8, cy + Math.sin(a) * r * 1.8]], pen(Math.max(1.4, r / 7), seed + i));
	}
	const disc = ellipse(cx, cy, r, r, 24);
	return { fill: shape(disc), ink: outline(disc, pen(Math.max(1.4, r / 8), seed + 20)) + rays };
}

function moonAt(cx: number, cy: number, r: number, seed: number) {
	const outer = arc(cx, cy, r, r, 0.9, 0.9 + Math.PI * 1.55, 26);
	const inner = arc(cx + r * 0.5, cy - r * 0.32, r * 0.78, r * 0.78, 0.9 + Math.PI * 1.45, 0.75, 22);
	const crescent = [...outer, ...inner];
	return { fill: shape(crescent), ink: outline(crescent, pen(Math.max(1.3, r / 8), seed)) };
}

export const sun = sunAt;
export const moon = moonAt;

/** A browser window: frame, bar with three lights, address pill and reload arrow. The page area is returned for `sitePage`. */
export function browser(x0: number, y0: number, x1: number, y1: number, seed: number) {
	const bar = y0 + 46;
	const frame = box(x0, y0, x1, y1, 18, 4);
	const lights = [0, 1, 2].map((i) => outline(ellipse(x0 + 26 + i * 22, y0 + 23, 6.5, 6.5, 14), pen(1.6, seed + 10 + i))).join('');
	const pill = box(x0 + 100, y0 + 11, x1 - 70, y0 + 35, 12, 3);
	const rx = x1 - 38;
	const arrow = line(arc(rx, y0 + 23, 10, 10, -0.6, 4.2, 14), pen(1.8, seed + 20)) + stroke([[rx + 6, y0 + 9], [rx + 9, y0 + 16], [rx + 2, y0 + 18]], pen(1.8, seed + 21));
	return {
		cast: hatch([[x0 + 22, y1 + 4], [x1 + 14, y1 + 4], [x1 + 14, y0 + 30], [x1 + 4, y0 + 24], [x1 + 4, y1 - 4], [x0 + 22, y1 - 4]], 1.1, 6, seed + 1, { cluster: 5, skip: 0.3, trim: 0.5 }),
		fill: shape(frame),
		ink: outline(frame, { w: 2.6, heavy: 1.4, seed: seed + 2, over: 0.8, centre: [(x0 + x1) / 2, (y0 + y1) / 2] }) + stroke([[x0 + 2, bar], [x1 - 2, bar + 0.5]], pen(1.8, seed + 3)) + lights + outline(pill, pen(1.3, seed + 4)) + arrow,
		page: [x0 + 3, bar + 2, x1 - 3, y1 - 3] as [number, number, number, number],
		clip: shape(box(x0 + 3, bar + 2, x1 - 3, y1 - 3, 0)),
	};
}

/** The page inside a window: the same lines in both looks, plus a sun for day and a moon and stars for night. */
export function sitePage(x0: number, y0: number, x1: number, y1: number, seed: number) {
	const w = x1 - x0;
	const h = y1 - y0;
	const u = (fx: number) => x0 + fx * w;
	const v = (fy: number) => y0 + fy * h;
	const s = (n: number) => seed + n;
	let ink = '';
	ink += outline(ellipse(u(0.08), v(0.12), h * 0.055, h * 0.055, 16), pen(1.8, s(1)));
	ink += stroke([[u(0.14), v(0.12)], [u(0.3), v(0.12)]], { w: 5, seed: s(2), over: 0.3 });
	for (let i = 0; i < 2; i++) ink += stroke([[u(0.5 + i * 0.13), v(0.12)], [u(0.6 + i * 0.13), v(0.12)]], { w: 2.4, seed: s(3 + i), over: 0.3 });
	ink += stroke([[u(0.06), v(0.3)], [u(0.62), v(0.3)]], { w: 8, seed: s(6), over: 0.4, wobble: 1 });
	ink += stroke([[u(0.06), v(0.4)], [u(0.42), v(0.4)]], { w: 8, seed: s(7), over: 0.4, wobble: 1 });
	const pic = box(u(0.06), v(0.5), u(0.5), v(0.9), 8, 3);
	ink += outline(pic, pen(1.8, s(8), 1));
	const hills = [...curve([[u(0.06), v(0.8)], [u(0.18), v(0.66)], [u(0.3), v(0.76)], [u(0.4), v(0.64)], [u(0.5), v(0.74)]], 6), [u(0.5), v(0.9)], [u(0.06), v(0.9)]] as P[];
	ink += line(curve([[u(0.065), v(0.8)], [u(0.18), v(0.66)], [u(0.3), v(0.76)], [u(0.4), v(0.64)], [u(0.495), v(0.74)]], 6), pen(1.6, s(9)));
	for (let i = 0; i < 4; i++) ink += stroke([[u(0.57), v(0.56 + i * 0.09)], [u(i === 3 ? 0.78 : 0.93), v(0.56 + i * 0.09)]], { w: 2.4, seed: s(10 + i), over: 0.4 });
	const stars = [star(u(0.17), v(0.58), h * 0.022), star(u(0.27), v(0.55), h * 0.016), star(u(0.12), v(0.66), h * 0.014)].map((p, i) => outline(p, pen(1.1, s(30 + i)))).join('');
	return {
		bg: shape(box(x0, y0, x1, y1, 0)),
		ink,
		hills: shape(hills),
		daySky: sunAt(u(0.38), v(0.6), h * 0.045, s(40)),
		nightSky: moonAt(u(0.38), v(0.6), h * 0.05, s(50)),
		stars,
		dayIcon: sunAt(u(0.92), v(0.12), h * 0.035, s(60)),
		nightIcon: moonAt(u(0.92), v(0.12), h * 0.045, s(70)),
	};
}

/** A plain ink button that dips when pressed: face, outline and the hatched side under it. */
export function pressable(x0: number, y0: number, x1: number, y1: number, seed: number) {
	const face = box(x0, y0, x1, y1, Math.min(22, (y1 - y0) / 2.6), 4);
	const side = box(x0 + 4, y0 + 10, x1 + 6, y1 + 8, Math.min(22, (y1 - y0) / 2.6), 4);
	return {
		side: shape(side),
		sideInk: outline(side, pen(1.6, seed + 1)),
		sideHatch: hatch(side, 0.9, 5, seed + 2, { cluster: 4, skip: 0.3, trim: 0.5 }),
		fill: shape(face),
		ink: outline(face, { w: 2.6, heavy: 1.2, seed: seed + 3, over: 0.8, centre: [(x0 + x1) / 2, (y0 + y1) / 2] }),
		text: [at((x0 + x1) / 2), at((y0 + y1) / 2 + 2)] as [number, number],
	};
}

/** A reload arrow glyph centred at cx, cy, radius r. */
export function reloadGlyph(cx: number, cy: number, r: number, seed: number) {
	return line(arc(cx, cy, r, r, -0.5, 4.3, 18), { w: r / 5, seed, over: 0.3 }) + stroke([[cx + r * 0.62, cy - r * 1.32], [cx + r * 0.95, cy - r * 0.55], [cx + r * 0.12, cy - r * 0.45]], { w: r / 5.5, seed: seed + 1, over: 0.3 });
}

/** The theme switch: a track, a knob for each side, a sun at the left and a moon at the right. */
export function themeSwitch(x0: number, y0: number, x1: number, y1: number, seed: number) {
	const r = (y1 - y0) / 2;
	const track = box(x0, y0, x1, y1, r - 1, 6);
	const knobR = r - 9;
	const dayKnob = ellipse(x0 + r, y0 + r, knobR, knobR, 28);
	const nightKnob = ellipse(x1 - r, y0 + r, knobR, knobR, 28);
	return {
		fill: shape(track),
		ink: outline(track, { w: 2.6, heavy: 1.2, seed: seed + 1, over: 0.8, centre: [(x0 + x1) / 2, (y0 + y1) / 2] }),
		dayKnob: { fill: shape(dayKnob), ink: outline(dayKnob, pen(2, seed + 2)) },
		nightKnob: { fill: shape(nightKnob), ink: outline(nightKnob, pen(2, seed + 3)) },
		sun: sunAt(x0 + r, y0 + r, knobR * 0.42, seed + 10),
		moon: moonAt(x1 - r, y0 + r, knobR * 0.5, seed + 30),
		ghostSun: sunAt(x0 + r, y0 + r, knobR * 0.36, seed + 40),
		ghostMoon: moonAt(x1 - r, y0 + r, knobR * 0.44, seed + 50),
	};
}
