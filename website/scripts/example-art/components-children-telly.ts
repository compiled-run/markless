// The television for the Components "put your own markup inside a component" take: a 1970s lounge, the set on its legs with rabbit ears and a twelve-stop channel dial, what is on each channel, the snow between channels, the glass, and the sofa with a grandfather and a girl watching.
import { Paint, arc, capsule, dot, draw, ellipse, letters, lettersWidth, loop, random, rect, ring, shade, shift } from './components-children-paint.ts';
import type { P } from './components-children-paint.ts';
import { roundRect } from '../../components/figures/ink/desk.ts';
import { YELLOW, write } from './kit.ts';
import { BLUE, GREEN, RED } from './computed-chain-kit.ts';

const WOOD = '#d9a066';
const DARK_WOOD = '#a8714a';
const CREAM = '#efe6d2';
const TUBE = '#3d3a36';
const HAIR = '#3a322b';
const WHITE = '#f6f1e6';

// The set is 100 x 82: rabbit ears to y 18, the cabinet 18 to 72, the legs to 81.
// The screen opening is (11, 25.5) to (63, 64.5); the dial, 25 across, turns round DIAL under its mark.
export const DIAL: P = [83.65, 38.6];

function set(): string {
	const p = new Paint(9101);
	const s = p.s;

	// Rabbit ears on their dome.
	p.chalk(() => {
		draw(s, [[46.5, 15.5], [24, 1.8]], 1.1);
		draw(s, [[53.5, 15.5], [77, 2.6]], 1.1);
		dot(s, 24, 1.8, 1.2);
		dot(s, 77, 2.6, 1.2);
	});
	p.part([...arc(50, 18.2, 7.5, 4, 180, 360, 14)], '#8a8378', 1.2);

	// The legs, tapered, with their brass caps.
	for (const [top, foot] of [[[10, 71], [8.4, 79.5]], [[90, 71], [91.6, 79.5]]] as [P, P][]) {
		const leg: P[] = [[top[0] - 2.4, top[1]], [top[0] + 2.4, top[1]], [foot[0] + 1.1, foot[1]], [foot[0] - 1.1, foot[1]]];
		p.part(leg, DARK_WOOD, 1.2);
		p.part(rect(foot[0] - 1.3, foot[1], foot[0] + 1.3, foot[1] + 1.4), YELLOW, 0.8);
	}

	// The wooden cabinet and its grain.
	const cabinet = roundRect(2, 18, 98, 72, 5);
	p.part(cabinet, WOOD, 1.7);
	p.ink(() => {
		for (let y = 20.5; y < 71; y += 3.2) {
			const wave: P[] = Array.from({ length: 26 }, (_, i): P => [3 + i * 3.76, y + Math.sin(i * 0.7 + y) * 0.5 + (i > 14 && i < 18 ? Math.sin(i) * 1.2 : 0)]);
			draw(s, wave, 0.3);
		}
		draw(s, [[4, 70.2], [96, 70.2]], 0.6);
	});

	// The cream mask round the tube, and the tube's own dark glass behind the picture.
	p.part(roundRect(6, 22, 68, 68, 6), CREAM, 1.4);
	p.part(roundRect(10, 24.5, 64, 65.5, 7), TUBE, 1.3);

	// The control panel: the mark the channel dial is read against, and the speaker grille.
	p.part(roundRect(70.5, 22, 96.8, 68, 3), CREAM, 1.3);
	p.flat([[DIAL[0] - 1.7, 23.2], [DIAL[0] + 1.7, 23.2], [DIAL[0], 25.8]], '#2d2a24');
	p.part(roundRect(73.5, 54, 94, 66, 2), '#c9bca4', 1.1);
	p.raw(`<path stroke="#2d2a24" stroke-width=".55" stroke-linecap="round" d="${Array.from({ length: 10 }, (_, i) => `M${75.6 + i * 1.9} 55.6V64.4`).join('')}"/>`);
	return p.done('0 0 100 82');
}

// The channel dial, 26 x 26: a cream skirt with channels 2 to 13 round it, anticlockwise so a clockwise turn brings the next one up to the mark, and a ridged bakelite grip with a bar across it.
function knob(): string {
	const p = new Paint(9201);
	const s = p.s;
	const c = 13;
	p.part(ellipse(c, c, 12.4, 12.4, 40), CREAM, 1.3);
	for (let channel = 2; channel <= 13; channel++) {
		const a = ((-90 - (channel - 2) * 30) * Math.PI) / 180;
		const text = String(channel);
		const h = 2.5;
		const w = lettersWidth(text, h);
		const [x, y] = [c + Math.cos(a) * 10.1, c + Math.sin(a) * 10.1];
		const turn = -(channel - 2) * 30;
		p.raw(`<g transform="rotate(${turn} ${x.toFixed(2)} ${y.toFixed(2)})">`);
		letters(p, text, x - w / 2, y - h / 2, h, 0.42);
		p.raw('</g>');
	}
	p.part(ellipse(c, c, 7.6, 7.6, 30), '#9c7652', 1.2);
	p.ink(() => {
		for (let k = 0; k < 24; k++) {
			const a = (k / 24) * Math.PI * 2;
			draw(s, [[c + Math.cos(a) * 6.5, c + Math.sin(a) * 6.5], [c + Math.cos(a) * 7.5, c + Math.sin(a) * 7.5]], 0.45);
		}
	});
	p.part(capsule([[c, c - 6.6], [c, c + 6.6]], 2), '#c9a57e', 1);
	p.ink(() => shade(s, capsule([[c + 0.8, c - 1], [c + 0.8, c + 6]], 0.8), -0.9, 1));
	return p.done('0 0 26 26');
}

// One channel's picture is 104 x 78.
type Look = { skin: string; hair: 'afro' | 'short' | 'bun'; grey?: boolean; glasses?: boolean };

function face(p: Paint, cx: number, cy: number, r: number, look: Look) {
	const s = p.s;
	if (look.hair === 'afro') p.part(ellipse(cx, cy - r * 0.35, r * 1.75, r * 1.6, 30), HAIR, 1.3);
	if (look.hair === 'bun') p.part(ellipse(cx, cy - r * 1.25, r * 0.6, r * 0.5, 16), '#d9d4ca', 1.1);
	for (const side of [-1, 1]) p.part(ellipse(cx + side * r, cy + r * 0.1, r * 0.2, r * 0.28, 10), look.skin, 1);
	p.part(ellipse(cx, cy, r, r * 1.15, 30), look.skin, 1.3);
	if (look.hair === 'short' || look.hair === 'bun') {
		const cap: P[] = [...arc(cx, cy - r * 0.05, r * 1.04, r * 1.18, 180, 360, 18), [cx + r * 1.02, cy - r * 0.25], [cx + r * 0.3, cy - r * 0.62], [cx - r * 0.6, cy - r * 0.5], [cx - r * 1.02, cy - r * 0.25]];
		p.part(cap, look.grey ? '#d9d4ca' : HAIR, 1.1);
	}
	p.ink(() => {
		const ey = cy - r * 0.08;
		for (const side of [-1, 1]) {
			dot(s, cx + side * r * 0.4, ey, r * 0.09);
			draw(s, arc(cx + side * r * 0.4, ey - r * 0.32, r * 0.24, r * 0.1, 200, 340, 6), 0.6);
			if (look.glasses) loop(s, ellipse(cx + side * r * 0.4, ey, r * 0.3, r * 0.26, 14), 0.6);
		}
		if (look.glasses) draw(s, [[cx - r * 0.1, ey], [cx + r * 0.1, ey]], 0.6);
		draw(s, [[cx, ey + r * 0.15], [cx - r * 0.12, ey + r * 0.45], [cx + r * 0.08, ey + r * 0.48]], 0.6);
		draw(s, arc(cx, cy + r * 0.5, r * 0.32, r * 0.18, 20, 160, 8), 0.8);
	});
}

function news(p: Paint, o: number) {
	const s = p.s;
	const at = (pts: P[]) => shift(pts, o, 0);
	p.flat(at(rect(0, 0, 104, 78)), '#c6dbe8');
	p.part(at(roundRect(10, 6, 94, 50, 3)), '#e9f0f2', 1);
	for (const land of [
		[[20, 16], [32, 12], [40, 18], [36, 28], [28, 34], [24, 26]],
		[[44, 14], [56, 10], [64, 16], [60, 22], [66, 34], [58, 42], [52, 30], [46, 24]],
		[[70, 14], [86, 12], [90, 22], [80, 26], [72, 22]],
		[[78, 34], [88, 32], [90, 40], [82, 42]],
	] as P[][])
		p.part(at(land), '#bcd5a8', 0.7);
	p.ink(() => {
		for (const x of [30, 52, 74]) draw(s, at([[x, 7], [x, 49]]), 0.25);
		for (const y of [20, 34]) draw(s, at([[11, y], [93, y]]), 0.25);
	});
	const blouse: P[] = [[26, 78], [30, 58], [40, 50], [64, 50], [74, 58], [78, 78]];
	p.part(at(blouse), '#e8a7a0', 1.2);
	face(p, o + 52, 32, 9.5, { skin: '#7d4e33', hair: 'afro' });
	p.part(at([[44, 50], [52, 58], [47, 62], [41, 51]]), WHITE, 1);
	p.part(at([[60, 50], [52, 58], [57, 62], [63, 51]]), WHITE, 1);
	p.part(at(rect(0, 60, 104, 78)), '#c79a6e', 1.2);
	p.ink(() => {
		for (const y of [64, 69, 74]) draw(s, at([[2, y], [102, y + 0.5]]), 0.3);
	});
	p.part(at([[38, 58], [64, 57], [66, 63], [36, 64]]), WHITE, 0.9);
	p.ink(() => {
		for (const y of [59.5, 61.5]) draw(s, at([[41, y], [61, y - 0.3]]), 0.35);
	});
	for (const side of [-1, 1]) p.part(at(ellipse(52 + side * 15, 59, 3, 2.2, 12)), '#7d4e33', 0.9);
}

function weather(p: Paint, o: number) {
	const s = p.s;
	const at = (pts: P[]) => shift(pts, o, 0);
	p.flat(at(rect(0, 0, 104, 78)), '#e6dfcf');
	p.part(at(roundRect(32, 6, 100, 72, 2)), '#b8d4e6', 1.1);
	p.part(at([[46, 10], [64, 8], [72, 16], [84, 14], [92, 26], [86, 40], [90, 54], [78, 66], [62, 68], [56, 56], [48, 50], [50, 36], [42, 24]]), '#c7dcae', 1);
	// A sun with a 24 on it, and a raincloud with a 12.
	p.part(at(ellipse(60, 26, 6.2, 6.2, 20)), YELLOW, 1);
	p.ink(() => {
		for (let k = 0; k < 10; k++) {
			const a = (k / 10) * Math.PI * 2;
			draw(s, at([[60 + Math.cos(a) * 7.6, 26 + Math.sin(a) * 7.6], [60 + Math.cos(a) * 10, 26 + Math.sin(a) * 10]]), 0.7);
		}
	});
	letters(p, '24', o + 56.2, 23.6, 4.6, 0.75);
	const cloud: P[] = [...arc(74, 46, 6, 5, 180, 270, 6), ...arc(81, 42, 6.5, 6, 200, 340, 8), ...arc(88, 46, 5, 4.5, 270, 360, 6), [93, 50], [70, 50]];
	p.part(at(cloud), WHITE, 1);
	p.ink(() => {
		for (const x of [74, 80, 86]) draw(s, at([[x, 53], [x - 1.5, 57]]), 0.8);
	});
	letters(p, '12', o + 77.6, 43.4, 4.6, 0.75);
	// The weatherman, glasses and a kipper tie, pointing at the rain.
	const suit: P[] = [[2, 78], [5, 52], [14, 46], [26, 46], [34, 52], [36, 78]];
	p.part(at(suit), '#a0704c', 1.2);
	p.part(at([[17, 46], [23, 46], [25, 66], [20, 72], [15, 66]]), '#e0a050', 0.9);
	p.part(at([[15, 46], [20, 50], [25, 46], [22, 44], [18, 44]]), WHITE, 0.8);
	face(p, o + 20, 33, 8.5, { skin: '#e2b48a', hair: 'short', glasses: true });
	p.part(at(capsule([[30, 54], [40, 46], [48, 40]], 2.6)), '#a0704c', 1);
	p.part(at(ellipse(49.5, 39.5, 2.6, 2.4, 10)), '#e2b48a', 0.9);
	p.ink(() => draw(s, at([[50, 39], [71, 46]]), 1));
}

function cooking(p: Paint, o: number) {
	const s = p.s;
	const at = (pts: P[]) => shift(pts, o, 0);
	p.flat(at(rect(0, 0, 104, 78)), '#f3e3c4');
	p.ink(() => {
		for (let x = 8; x < 104; x += 12) draw(s, at([[x, 0], [x, 52]]), 0.3);
		for (let y = 10; y < 52; y += 12) draw(s, at([[0, y], [104, y]]), 0.3);
	});
	// A hanging pan and a wall clock behind her.
	p.part(at(ellipse(88, 18, 7, 7, 20)), '#c8bfae', 1);
	p.ink(() => draw(s, at([[88, 11], [88, 4]]), 1));
	const top: P[] = [[16, 78], [20, 54], [30, 46], [50, 46], [60, 54], [62, 78]];
	p.part(at(top), GREEN, 1.2);
	p.part(at([[28, 52], [52, 52], [54, 78], [26, 78]]), WHITE, 1);
	p.ink(() => draw(s, at([[30, 52], [36, 46]]), 0.6));
	face(p, o + 40, 30, 9, { skin: '#a56c48', hair: 'bun', grey: true });
	p.part(at(rect(0, 60, 104, 78)), BLUE, 1.2);
	// The jelly on its plate, ridged and wobbling.
	p.part(at(ellipse(76, 60, 17, 3.4, 22)), WHITE, 1);
	const jelly: P[] = [[62, 59], [63, 46], [66, 38], [72, 34], [80, 34], [86, 38], [89, 46], [90, 59]];
	p.part(at(jelly), '#f7a8c4', 1.3);
	p.ink(() => {
		for (const x of [68, 72.5, 76.5, 81, 85]) draw(s, at([[x + (x - 76) * 0.25, 58], [x, 40], [x + (x - 76) * -0.1, 36]]), 0.5);
		draw(s, at([[62, 46], [89, 46]]), 0.5);
		for (const side of [-1, 1]) {
			draw(s, at(arc(76 + side * 17, 44, 2.2, 5, side < 0 ? 120 : -60, side < 0 ? 240 : 60, 6)), 0.6);
			draw(s, at(arc(76 + side * 20, 44, 2.2, 7, side < 0 ? 120 : -60, side < 0 ? 240 : 60, 6)), 0.6);
		}
	});
	p.part(at(ellipse(76, 31, 2.6, 2.6, 12)), RED, 0.9);
	for (const side of [-1, 1]) p.part(at(ellipse(76 + side * 13, 62, 3, 2.3, 12)), '#a56c48', 0.9);
}

function moon(p: Paint, o: number) {
	const s = p.s;
	const at = (pts: P[]) => shift(pts, o, 0);
	p.flat(at(rect(0, 0, 104, 78)), '#26231f');
	const rnd = random(99);
	for (let k = 0; k < 26; k++) p.flat(at(ellipse(rnd() * 104, rnd() * 44, 0.45, 0.45, 6)), WHITE);
	p.part(at(ellipse(86, 14, 7, 7, 22)), BLUE, 0.9);
	p.part(at([[80, 11], [86, 9], [89, 13], [85, 18], [81, 16]]), GREEN, 0.6);
	p.part(at([[0, 54], [24, 50], [52, 53], [80, 49], [104, 52], [104, 78], [0, 78]]), '#c4bfb4', 1.2);
	for (const [x, y, r] of [[16, 64, 6], [78, 66, 8], [92, 57, 4], [40, 72, 4]] as [number, number, number][]) p.part(at(ellipse(x, y, r, r * 0.3, 16)), '#a8a39a', 0.8);
	// The flag on its pole, and the astronaut standing by it.
	p.ink(() => draw(s, at([[66, 58], [66, 16]]), 1));
	p.part(at(rect(66, 16, 86, 28)), WHITE, 0.9);
	p.ink(() => {
		for (const y of [19, 22, 25]) draw(s, at([[72, y], [85.5, y]]), 0.5);
		shade(s, at(rect(66.5, 16.5, 72, 22)), -0.9, 1);
	});
	p.part(at(roundRect(30, 30, 40, 50, 2)), '#d9d4ca', 1);
	p.part(at(capsule([[38, 34], [44, 56]], 1)), WHITE, 0.8);
	for (const x of [41, 51]) p.part(at(capsule([[x, 50], [x - (x < 46 ? 1 : -1), 60]], 3.2)), WHITE, 1.1);
	p.part(at(roundRect(36, 32, 56, 54, 4)), WHITE, 1.2);
	for (const [a, b] of [[[37, 36], [30, 47]], [[55, 36], [62, 44]]] as [P, P][]) p.part(at(capsule([a, b], 2.6)), WHITE, 1);
	for (const x of [39, 53]) p.part(at(roundRect(x - 4, 60, x + 4, 64, 1.5)), '#d9d4ca', 1);
	p.part(at(ellipse(46, 24, 8.5, 8, 24)), WHITE, 1.2);
	p.part(at(ellipse(46, 25, 6, 5, 20)), '#d9a040', 1);
	p.ink(() => {
		draw(s, at(arc(44.5, 23.5, 3, 2, 200, 280, 6)), 0.6);
		for (const [x, y] of [[20, 58], [26, 60], [12, 61]] as P[]) loop(s, at(ellipse(x, y, 1.6, 0.6, 8)), 0.4);
	});
}

function bars(p: Paint, o: number) {
	const s = p.s;
	const at = (pts: P[]) => shift(pts, o, 0);
	const top = ['#e8e4dc', YELLOW, '#8fd3d8', GREEN, '#e7a0d0', RED, BLUE];
	top.forEach((c, i) => p.flat(at(rect((i * 104) / 7, 0, ((i + 1) * 104) / 7, 54)), c));
	const middle = [BLUE, '#26231f', '#e7a0d0', '#26231f', '#8fd3d8', '#26231f', '#e8e4dc'];
	middle.forEach((c, i) => p.flat(at(rect((i * 104) / 7, 54, ((i + 1) * 104) / 7, 60)), c));
	const bottom = ['#3b4a6b', WHITE, '#5b3f6b', '#26231f', '#26231f', '#1a1816', '#3a3632'];
	bottom.forEach((c, i) => p.flat(at(rect((i * 104) / 7, 60, ((i + 1) * 104) / 7, 78)), c));
	p.ink(() => {
		for (let i = 1; i < 7; i++) draw(s, at([[(i * 104) / 7, 0], [(i * 104) / 7, 78]]), 0.35);
		draw(s, at([[0, 54], [104, 54]]), 0.4);
		draw(s, at([[0, 60], [104, 60]]), 0.4);
	});
}

// Snow: the hiss of a channel with nothing on it.
function snow(p: Paint, o: number, seed: number, grey = '#a8a39a') {
	const at = (pts: P[]) => shift(pts, o, 0);
	p.flat(at(rect(0, 0, 104, 78)), grey);
	const rnd = random(seed);
	let light = '';
	let dark = '';
	for (let k = 0; k < 420; k++) {
		const [x, y] = [o + rnd() * 104, rnd() * 78];
		const l = 0.6 + rnd() * 1.8;
		const d = `M${x.toFixed(1)} ${y.toFixed(1)}h${l.toFixed(1)}v.7h-${l.toFixed(1)}z`;
		if (rnd() > 0.5) light += d;
		else dark += d;
	}
	p.raw(`<path fill="${WHITE}" d="${light}"/><path fill="#26231f" opacity=".8" d="${dark}"/>`);
}

// Channels 2 to 13. Five stations are on the air; every other stop is snow.
const ON_AIR: Record<number, (p: Paint, o: number) => void> = { 2: news, 4: weather, 7: cooking, 9: moon, 11: bars };

function programmes(): string {
	const p = new Paint(9301);
	for (let channel = 2; channel <= 13; channel++) {
		const o = (channel - 2) * 104;
		const show = ON_AIR[channel];
		if (show) show(p, o);
		else snow(p, o, 500 + channel);
	}
	return p.done(`0 0 ${12 * 104} 78`);
}

function snowSheet(): string {
	const p = new Paint(9401);
	snow(p, 0, 71, '#b3aea4');
	snow(p, 104, 73, '#b3aea4');
	return p.done('0 0 208 78');
}

// The glass over the picture: the tube's dark corners and a window's reflection.
function glass(): string {
	const p = new Paint(9501);
	const s = p.s;
	p.ink(() => {
		for (const [x, y] of [[0, 0], [104, 0], [0, 78], [104, 78]] as P[]) {
			const sx = x ? -1 : 1;
			const sy = y ? -1 : 1;
			shade(s, [[x, y], [x + sx * 16, y], [x + sx * 4, y + sy * 4], [x, y + sy * 13]], -0.9, 1.4);
		}
	});
	const glint = capsule(arc(46, 44, 36, 34, 200, 248, 10), 1.6);
	p.raw(`<path fill="#fff" opacity=".5" d="M${glint.map(([x, y]) => `${x.toFixed(1)} ${y.toFixed(1)}`).join('L')}z"/>`);
	const dotGlint = capsule([[14, 34], [13.6, 40]], 1.1);
	p.raw(`<path fill="#fff" opacity=".4" d="M${dotGlint.map(([x, y]) => `${x.toFixed(1)} ${y.toFixed(1)}`).join('L')}z"/>`);
	return p.done('0 0 104 78');
}

// The lounge, 200 x 160: patterned wallpaper, a sunburst clock, a standard lamp, a rubber plant, the skirting and the carpet.
function lounge(): string {
	const p = new Paint(9601);
	const s = p.s;
	// Wallpaper: pairs of stripes, a small four-petal flower between each pair.
	const flowers: P[] = [];
	for (let x = 10, col = 0; x < 200; x += 20, col++) for (let y = col % 2 ? 14 : 30; y < 116; y += 32) flowers.push([x, y]);
	for (const [x, y] of flowers) for (const a of [0, 90]) p.fill(shift(ellipse(0, 0, a ? 1.5 : 5.6, a ? 5.6 : 1.5, 14), x, y), '#f4c49a');
	p.chalk(() => {
		for (let x = 20; x < 200; x += 20) {
			draw(s, [[x - 1.2, 0], [x - 1.2, 122]], 0.4);
			draw(s, [[x + 1.2, 0], [x + 1.2, 122]], 0.4);
		}
		for (const [x, y] of flowers) {
			for (const a of [0, 90, 180, 270]) {
				const r = (a * Math.PI) / 180;
				loop(s, ellipse(0, 0, 2.6, 1.5, 10).map(([ex, ey]): P => [x + Math.cos(r) * 3 + ex * Math.cos(r) - ey * Math.sin(r), y + Math.sin(r) * 3 + ex * Math.sin(r) + ey * Math.cos(r)]), 0.4);
			}
			dot(s, x, y, 0.8);
		}
		draw(s, [[0, 122], [200, 122]], 1.3);
		draw(s, [[0, 127], [200, 127.3]], 1.1);
		const rnd = random(31);
		for (let k = 0; k < 150; k++) {
			const [x, y] = [rnd() * 200, 130 + rnd() * 28];
			draw(s, [[x, y], [x + (rnd() - 0.5) * 1.4, y - 1.6]], 0.45);
		}
	});

	// The sunburst clock.
	p.chalk(() => {
		for (let k = 0; k < 16; k++) {
			const a = (k / 16) * Math.PI * 2;
			draw(s, [[38 + Math.cos(a) * 6, 17 + Math.sin(a) * 6], [38 + Math.cos(a) * (k % 2 ? 10 : 12), 17 + Math.sin(a) * (k % 2 ? 10 : 12)]], 0.9);
		}
	});
	p.part(ellipse(38, 17, 5.5, 5.5, 20), YELLOW, 1.2);
	p.ink(() => {
		draw(s, [[38, 17], [38, 13.4]], 0.8);
		draw(s, [[38, 17], [40.8, 18.4]], 0.8);
	});

	// The standard lamp, on the carpet.
	p.chalk(() => draw(s, [[12, 48], [12, 140]], 1.3));
	p.part(ellipse(12, 141, 7, 2, 16), '#8a8378', 1.1);
	p.part([[4, 48], [20, 48], [17, 32], [7, 32]], '#f2d38a', 1.3);
	p.ink(() => {
		for (let x = 4.5; x < 20; x += 1.6) draw(s, [[x, 48], [x, 51]], 0.5);
	});

	// The rubber plant in its pot.
	for (const [x, y, a] of [[186, 96, -20], [192, 84, 25], [181, 82, -40], [188, 72, 10], [180, 104, -60], [195, 100, 50]] as [number, number, number][]) {
		const r = (a * Math.PI) / 180;
		const leaf = ellipse(0, 0, 3.4, 7.5, 16).map(([lx, ly]): P => [x + lx * Math.cos(r) - ly * Math.sin(r), y + lx * Math.sin(r) + ly * Math.cos(r)]);
		p.part(leaf, GREEN, 1);
	}
	p.chalk(() => draw(s, [[188, 120], [187, 96], [190, 78]], 1));
	p.part([[178, 118], [198, 118], [195, 138], [181, 138]], '#d9826f', 1.3);
	return p.done('0 0 200 160');
}

// The sofa back across the bottom of the lounge, 200 x 52 (lounge y 108 to 160): a grandfather in a cardigan and a girl kneeling up beside him, both seen from behind.
function sofa(): string {
	const p = new Paint(9701);
	const s = p.s;

	// Grandad: short white curls, a green cardigan.
	p.part([[48, 34], [54, 22], [64, 19], [78, 19], [88, 22], [94, 34]], '#8fb07a', 1.3);
	p.ink(() => draw(s, [[71, 19], [71, 33]], 0.6));
	p.part(rect(66, 12, 75, 21), '#7d4e33', 1);
	p.part([[56, 22], [62, 18], [66, 20], [70.5, 24], [75, 20], [79, 18], [85, 22]], '#8fb07a', 1.1);
	for (const side of [-1, 1]) p.part(ellipse(70.5 + side * 10.6, 8, 1.9, 2.9, 10), '#7d4e33', 1);
	const puff: P[] = Array.from({ length: 22 }, (_, i): P => {
		const t = (i / 22) * Math.PI * 2;
		const r = 1 + (i % 2 ? 0.05 : 0);
		return [70.5 + Math.cos(t) * 10.8 * r, 3.5 + Math.sin(t) * 11.2 * r];
	});
	p.part(puff, '#e6e1d6', 1.3);
	p.ink(() => {
		const rnd = random(17);
		for (let i = 0; i < 26; i++) {
			const t = rnd() * Math.PI * 2;
			const d = Math.sqrt(rnd()) * 0.8;
			draw(s, ring(70.5 + Math.cos(t) * 10 * d, 3.5 + Math.sin(t) * 10.4 * d, 1, 30, 250, 5), 0.4);
		}
	});

	// The girl: dark hair parted down the middle, two braids with bobbles, a striped top.
	const top: P[] = [[112, 34], [115, 17], [123, 11], [137, 11], [145, 17], [148, 34]];
	p.part(top, '#f2d38a', 1.3);
	p.ink(() => {
		for (const y of [15, 19.5, 24]) draw(s, [[114, y + 1], [146, y + 1]], 1.2);
	});
	for (const side of [-1, 1]) {
		const braid = capsule([[130 + side * 3.6, 4], [130 + side * 4.4, 12], [130 + side * 4.8, 20]], 1.9);
		p.part(braid, HAIR, 1);
		p.ink(() => {
			for (let k = 0; k < 4; k++) draw(s, [[130 + side * (3.7 + k * 0.3) - 1.5, 5.6 + k * 3.4], [130 + side * (3.7 + k * 0.3) + 1.5, 7 + k * 3.4]], 0.5);
		});
		p.part(ellipse(130 + side * 4.9, 22.2, 2, 2, 10), side < 0 ? RED : YELLOW, 0.9);
	}
	p.part(ellipse(130, -1, 8.4, 9.6, 28), HAIR, 1.3);
	p.ink(() => draw(s, [[130, -10.2], [130, 7.6]], 0.7));

	// The sofa: a long mustard back, channel-tufted, with its rolled arms.
	const back: P[] = [[16, 40], [16, 32], [20, 27], [100, 26], [180, 27], [184, 32], [184, 40]];
	p.part(back, '#e3b25a', 1.6);
	p.ink(() => {
		for (let x = 30; x < 180; x += 16) draw(s, [[x, 29], [x + 0.3, 39]], 0.7);
		for (let x = 22; x < 180; x += 16) dot(s, x, 37, 0.8);
		shade(s, [[17, 32], [21, 30], [23, 40], [17, 40]], -0.9, 2);
	});
	for (const x of [9, 191]) p.part([...arc(x, 36, 7.5, 6, 180, 360, 12), [x + 7.5, 40], [x - 7.5, 40]], '#d39a4a', 1.4);
	return p.done('0 -12 200 52');
}

write('cp-telly-set', set());
write('cp-telly-knob', knob());
write('cp-telly-programmes', programmes());
write('cp-telly-snow', snowSheet());
write('cp-telly-glass', glass());
write('cp-telly-lounge', lounge());
write('cp-telly-sofa', sofa());
