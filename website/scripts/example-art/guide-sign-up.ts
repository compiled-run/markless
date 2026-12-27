// Cloudflare's sign-up page drawn over a picture of the real one (dash.cloudflare.com/sign-up, 940 wide), at a fifth of its size: every box sits where the real one does.
// Run from website/: node --experimental-strip-types scripts/example-art/guide-sign-up.ts
import { hatch, pathOf, stroke, wash } from '../../components/figures/ink/ink.ts';
import { box, dot, ellipse, part, roundRect, sheet } from './pages-run-kit.ts';
import type { P } from './pages-run-kit.ts';
import { arc } from './kit.ts';
import { BAR, drawn, guidePen } from './guide-pen.ts';
import { save } from './pages-round3-save.ts';

const HIGH = 188;
const [RED, AMBER, GREEN, BLUE, SEND] = ['#ea6a5e', '#f7c948', '#6fb56f', '#5b94ea', '#6ea2f5'];

/** `edge` is how far the words and boxes at the top sit in from the window's right side. */
function page(name: string, wide: number, edge: number, seed: number) {
	const s = sheet(seed);
	const f = edge ? (wide - 1.8 - 89.6) / 2 : (wide - 89.6) / 2;
	const right = wide - edge;
	const marks: string[] = [];
	const { ink, ring, tone, field, browser } = guidePen(s);
	const at = (y: number) => y / 5 + BAR;

	const frame = browser(wide, HIGH);

	// The top: a globe, the language's arrow, and Support in its box.
	const globe = right - 43.4;
	ring(ellipse(globe, at(38), 1.6, 1.6, 16), 0.3, false);
	ring(ellipse(globe, at(38), 0.7, 1.6, 12), 0.22, false);
	ink([[globe - 1.6, at(38)], [globe + 1.6, at(38)]], 0.24, 0);
	ink([[right - 26.6, at(35.5)], [right - 25.5, at(41)], [right - 24.3, at(35.5)]], 0.4, 0);
	field(right - 22.4, at(19), 17, 7.6);

	// The three buttons, the line under them, and the two boxes to type in.
	for (const y of [168, 224, 280]) field(f, at(y), 89.6, 8);
	ink([[f, at(341)], [f + 89.6, at(340)]], 0.35);
	field(f, at(386), 89.6, 7.4, false);
	field(f, at(467), 89.6, 8, false);
	const eye: P = [f + 84.6, at(487)];
	ink([[eye[0] - 2, eye[1]], [eye[0] - 1, eye[1] - 1.1], [eye[0], eye[1] - 1.4], [eye[0] + 1, eye[1] - 1.1], [eye[0] + 2, eye[1]]], 0.35, 0.1);
	ink([[eye[0] - 2, eye[1]], [eye[0] - 1, eye[1] + 1.1], [eye[0], eye[1] + 1.4], [eye[0] + 1, eye[1] + 1.1], [eye[0] + 2, eye[1]]], 0.35, 0.1);
	dot(s, eye[0], eye[1], 0.6);

	// The ticked box, with a tick bigger than the box.
	const tick = roundRect(f + 0.1, at(550.5), f + 3.6, at(568), 0.6);
	ring(tick, 0.4);
	ink([[f + 0.8, at(558)], [f + 1.7, at(564.5)], [f + 4.4, at(546)]], 0.8, 0);

	// The human check.
	const check = box(f, at(612), f + 89.6, at(677));
	ring(check, 0.45);
	ring(roundRect(f + 2.6, at(632), f + 7.6, at(657), 0.7), 0.45);

	// Google's G, in its four colours.
	const [gx, gy] = [f + 27.6, at(188)];
	const slice = (from: number, to: number): P[] => [...arc(gx, gy, 2.1, 2.1, from, to, 10), ...arc(gx, gy, 1.15, 1.15, to, from, 10)];
	marks.push(
		part(s, () => {
			for (const [shape, colour] of [[slice(205, 318), RED], [slice(152, 205), AMBER], [slice(42, 152), GREEN], [slice(0, 42), BLUE], [box(gx, gy - 0.45, gx + 2.1, gy + 0.5), BLUE]] as const)
				s.wash += `<path fill="${colour}" d="${pathOf(shape, true)}"/>`;
			for (const r of [2.15, 1.12]) s.ink += stroke(arc(gx, gy, r, r, 40, 318, 22), { w: 0.11, seed: s.seed++, over: 0 });
			s.ink += stroke([[gx + 0.1, gy - 0.5], [gx + 2.2, gy - 0.5], [gx + 2.1, gy + 0.6], [gx + 1.6, gy + 1.4]], { w: 0.11, seed: s.seed++, over: 0 });
		}),
	);

	// Sign up, coloured in with a blue pencil that goes over the edges.
	const send = roundRect(f, at(765), f + 89.6, at(801), 1.7);
	marks.push(
		part(s, () => {
			s.wash += `<path fill="${SEND}" opacity=".9" d="${wash(send.map(([x, y]) => [x + 0.5, y + 0.4]), s.seed++, 0.3, 0.7)}"/>`;
			s.wash += `<path fill="none" stroke="#3d74d6" stroke-width=".45" stroke-linecap="round" opacity=".55" d="${hatch(box(f + 1, at(768), f + 89, at(800)), -0.6, 1, s.seed++, { cluster: 6, skip: 0.1, trim: 0.2, bow: 0.3 })}"/>`;
			tone([[f + 2, at(802)], [f + 90, at(802)], [f + 90, at(775)], [f + 91.2, at(778)], [f + 91.2, at(809)], [f + 3, at(809)]], -0.8, 0.8);
			ring(send, 0.6);
		}),
	);

	save(name, drawn(s, wide, HIGH, frame, marks.join('')));
}

page('guide-sign-up-cloudflare', 188, 0, 42001);
page('guide-sign-up-cloudflare-phone', 106, 3.7, 42501);
