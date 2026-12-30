// Cloudflare's dashboard at Workers & Pages, drawn over a picture of the real one (2026-12-26) with only the reader's app in it: wide, and on a phone without the menu.
// Run from website/: node --experimental-strip-types scripts/example-art/guide-cloudflare-dashboard.ts
import { hatch, stroke, wash } from '../../components/figures/ink/ink.ts';
import { arc, box, dot, part, roundRect, sheet } from './pages-run-kit.ts';
import type { P } from './pages-run-kit.ts';
import { drawn, guidePen } from './guide-pen.ts';
import { save } from './pages-round3-save.ts';

const LOOP = '#ee8a2a';
const SEND = '#6ea2f5';

function page(name: string, wide: number, high: number, menu: boolean, seed: number) {
	const s = sheet(seed);
	const marks: string[] = [];
	const { ink, ring, field, browser } = guidePen(s);
	const small = (x: number, y: number, rx: number, ry = rx, w = 0.3) => void (s.ink += stroke(arc(x, y, rx, ry, -80, 292, 18), { w, seed: s.seed++, over: 0, wobble: 0.05 }));
	const mark = (points: P[], w = 0.32) => void (s.ink += stroke(points, { w, seed: s.seed++, over: 0, wobble: 0.05 }));
	const left = menu ? 60 : 6;
	const right = wide - 8;
	const loop = (x: number, y: number, w: number, h: number) => {
		const round = (grow: number, from: number, to: number): P[] =>
			Array.from({ length: 49 }, (_, k): P => {
				const turn = from + ((to - from) * k) / 48;
				const flat = (v: number) => Math.sign(v) * Math.abs(v) ** 0.6;
				return [x + w / 2 + flat(Math.cos(turn)) * (w / 2 + grow), y + h / 2 + flat(Math.sin(turn)) * (h / 2 + grow) + (k / 48 - 0.5) * 0.7];
			});
		for (const [grow, from, to, w] of [[0, -2.5, 4.3, 0.55], [0.35, -1.2, 2.9, 0.28]] as const) marks.push(`<path fill="${LOOP}" d="${stroke(round(grow, from, to), { w, seed: s.seed++, over: 0, wobble: 0.15 })}"/>`);
	};

	const frame = browser(wide, high);
	ink([[2, 22], [wide - 3.4, 22.2]], 0.4);
	if (menu) {
		ink([[52, 12], [52.2, high - 3.6]], 0.4);
		field(5.4, 25.4, 42, 6.6, false);
		small(9.2, 28.4, 1.1, 1.1);
		mark([[10, 29.3], [11, 30.4]], 0.35);
		// The picture beside each name: a house, a clock, a globe, a heartbeat, and the Workers mark.
		mark([[7.4, 38], [9.2, 36.4], [11, 38]], 0.32);
		mark([[7.8, 38], [7.8, 39.8], [10.6, 39.8], [10.6, 38]], 0.32);
		small(9.2, 44.6, 1.6, 1.6, 0.3);
		mark([[9.2, 43.6], [9.2, 44.7], [10, 45.1]], 0.28);
		small(9.2, 51, 1.6, 1.6, 0.3);
		small(9.2, 51, 0.7, 1.6, 0.22);
		mark([[7.6, 51], [10.8, 51]], 0.22);
		mark([[7.4, 57.6], [8.4, 57.4], [9, 56], [9.8, 59], [10.3, 57.5], [11.2, 57.5]], 0.32);
		mark([[9.6, 71.6], [8, 73.6], [9.6, 75.6]], 0.34);
		mark([[9.6, 71.6], [11.2, 73.6], [9.6, 75.6]], 0.34);
		for (const y of [44.6, 51, 57.5]) mark([[44.4, y - 1.1], [45.6, y], [44.4, y + 1.1]], 0.34);
		mark([[43.6, 73], [44.8, 74.2], [46, 73]], 0.34);
		mark([[9.4, 77.6], [9.5, high - 4]], 0.3);
		loop(10.4, 76.6, 37.4, 6.8);
	}

	const send = roundRect(right - 40, 26.4, right, 34.8, 1.7);
	if (menu)
		marks.push(
			part(s, () => {
				s.wash += `<path fill="${SEND}" opacity=".9" d="${wash(send.map(([x, y]) => [x + 0.5, y + 0.4]), s.seed++, 0.3, 0.7)}"/>`;
				s.wash += `<path fill="none" stroke="#3d74d6" stroke-width=".45" stroke-linecap="round" opacity=".55" d="${hatch(box(right - 39, 27, right - 1, 34.4), -0.6, 1, s.seed++, { cluster: 6, skip: 0.1, trim: 0.2, bow: 0.3 })}"/>`;
				ring(send, 0.6);
			}),
		);
	const top = menu ? 41 : 36;
	field(left, top, right - left, 7.6);
	small(left + 4.4, top + 3.5, 1.2, 1.2);
	mark([[left + 5.3, top + 4.5], [left + 6.4, top + 5.6]], 0.35);

	// The reader's app: its card, a line across it, the three dots, and the loop.
	const card = top + 14;
	field(left, card, right - left, 22);
	ink([[left + 0.4, card + 14.6], [right - 0.6, card + 14.9]], 0.32);
	for (const x of [0, 1.7, 3.4]) dot(s, right - 8 + x, card + 7.2, 0.42);
	loop(left + 9.6, card + 1.9, menu ? 18.6 : 23, 6.4);
	save(name, drawn(s, wide, high, frame, marks.join('')));
}

page('guide-cf-dashboard', 188, 106, true, 49001);
page('guide-cf-dashboard-phone', 98, 84, false, 49501);
