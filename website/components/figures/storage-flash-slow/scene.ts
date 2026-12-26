// Two browser windows of the same little site, and under them one time slider over the first half-second of loading, a Play button and the switch.
import { at, browser, ellipse, line, outline, pressable, shape, sitePage, spotOf, stroke, themeSwitch } from '../storage-flash-kit/page.ts';
import type { P } from '../storage-flash-kit/page.ts';
import { END, SNAP } from './model.ts';

const W = 1440;
const H = 1050;
const TOP = 24;
const BOTTOM = 520;
const T0 = 380;
const T1 = 1330;
const TY = 765;

function side(x0: number, x1: number, seed: number) {
	const frame = browser(x0, TOP, x1, BOTTOM, seed);
	const [px0, py0, px1, py1] = frame.page;
	return { frame, page: sitePage(px0, py0, px1, py1, seed + 100), label: [at((x0 + x1) / 2), at(BOTTOM + 56)] as [number, number] };
}

const xOf = (ms: number) => T0 + ((T1 - T0) * ms) / END;

function track(seed: number) {
	let ticks = '';
	const labels: { i: number; text: string; x: number }[] = [];
	for (let i = 0; i <= 5; i++) {
		const x = xOf(i * 100);
		ticks += stroke([[x, TY + 4], [x, TY + 28]], { w: 2, seed: seed + i, over: 0.3 });
		labels.push({ i, text: String(i * 100), x: at(x) });
	}
	for (let i = 0; i < 25; i++) if (i % 5) ticks += stroke([[xOf(i * 20), TY + 4], [xOf(i * 20), TY + 14]], { w: 1.2, seed: seed + 20 + i, over: 0.2 });
	const knob = ellipse(T0, TY, 34, 34, 28);
	const snap: P[] = [[xOf(SNAP), TY - 26], [xOf(SNAP), TY + 6]];
	return {
		rail: line([[T0 - 6, TY], [T1 + 6, TY + 0.6]], { w: 4, heavy: 1, seed: seed + 50, over: 0.6 }),
		ticks,
		labels,
		labelY: at(TY + 72),
		snap: stroke(snap, { w: 5, seed: seed + 60, over: 0.3 }),
		knob: { fill: shape(knob), ink: outline(knob, { w: 2.6, heavy: 1.2, seed: seed + 71, over: 0.6, centre: [T0, TY] }) },
		value: [at(T0), at(TY - 56)] as [number, number],
		perMs: Math.round(((T1 - T0) * 0.5 * 1000) / END) / 1000,
		spot: spotOf(W, H, T0 - 20, TY - 90, T1 + 20, TY + 86),
	};
}

function playGlyph(cx: number, cy: number, r: number, seed: number) {
	return outline([[cx - r * 0.6, cy - r], [cx + r, cy], [cx - r * 0.6, cy + r]], { w: 2.4, seed, over: 0.4 });
}

export function drawing() {
	const play = pressable(30, 700, 300, 830, 900);
	const toggle = themeSwitch(460, 895, 720, 1015, 950);
	return {
		view: `0 0 ${at(W)} ${at(H)}`,
		left: side(30, 700, 100),
		right: side(740, 1410, 100),
		play: { ...play, glyph: playGlyph(70, 765, 20, 910), word: [at(198), at(767)] as [number, number], spot: spotOf(W, H, 20, 685, 320, 850) },
		track: track(800),
		toggle: { ...toggle, spot: spotOf(W, H, 450, 875, 730, 1035) },
		readout: [at(990), at(957)] as [number, number],
	};
}
