// The bus for the Components "let a component tell you what happened" take: the inside of a city bus with four passengers on the side seats, a stop button on each pole, the ding, and the display at the front.
import { YELLOW, arc, dot, draw, loop, shade, write } from './kit.ts';
import type { P } from '../../components/figures/ink/ink.ts';
import { ellipse } from '../../components/figures/ink/desk.ts';
import { BLUE, GREEN, RED, box } from './computed-chain-kit.ts';
import { GREY, Paint, SKIN, WHITE, capsule, head } from './components-callback-people.ts';
import type { Face } from './components-callback-people.ts';

// The bus is 400 x 240: ceiling to y 34, windows 38 to 100, the bench cushion at 158, the floor at 222.
// Each passenger has a 90 x 170 cell from x 10 + 90i, y 54 (feet at 128 + 94); the poles stand at x 100 + 90i.
const FLOOR = 222;
const CUSHION = 158;
const POLE = '#f2c94c';
const SEAT = '#9cc3e4';
const STEEL = '#c8bfae';
const PANEL = '#1f1d1a';

// The part of a polyline between x0 and x1, so the street stops at each window's frame.
function within(pts: P[], x0: number, x1: number): P[] {
	const out: P[] = [];
	for (let i = 0; i < pts.length; i++) {
		const a = pts[i];
		const b = pts[i + 1];
		if (!a) continue;
		if (a[0] >= x0 && a[0] <= x1) out.push(a);
		if (!b) continue;
		for (const edge of [x0, x1]) {
			if ((a[0] - edge) * (b[0] - edge) < 0) {
				const t = (edge - a[0]) / (b[0] - a[0]);
				out.push([edge, a[1] + (b[1] - a[1]) * t]);
			}
		}
	}
	return out.sort((m, n) => m[0] - n[0] || 0);
}

const WINDOWS = [0, 1, 2, 3].map((i): [number, number] => [12 + i * 95, 100 + i * 95]);

function inside(): string {
	const p = new Paint(8101);
	const s = p.s;

	// The ceiling and the display hanging from it.
	draw(s, [[0, 3], [400, 3.5]], 1.4);
	draw(s, [[0, 30], [400, 30]], 0.9);
	for (const x of [96, 304]) draw(s, [[x, 4], [x, 8]], 1.2);
	const display = box(78, 7, 322, 29);
	loop(s, box(76, 5, 324, 31), 1.2);
	p.part(display, PANEL, 1.6);
	p.raw(`<path fill="none" stroke="#5a4a2c" stroke-width=".5" stroke-dasharray=".1 2.2" stroke-linecap="round" d="${[11, 15, 19, 23, 27].map((y) => `M84 ${y}H316`).join('')}"/>`);

	// The windows, the street going by outside, and the pillars between them.
	for (const [x0, x1] of WINDOWS) {
		loop(s, [[x0 + 4, 38], [x1 - 4, 38], [x1, 42], [x1, 96], [x1 - 4, 100], [x0 + 4, 100], [x0, 96], [x0, 42]], 1.4);
	}
	// Rooftops and shopfronts, as one skyline across all four.
	const sky: P[] = [[12, 74], [30, 74], [30, 58], [58, 58], [58, 66], [92, 66], [92, 50], [128, 50], [128, 70], [160, 70], [160, 56], [176, 48], [192, 56], [192, 72], [236, 72], [236, 52], [270, 52], [270, 64], [300, 64], [300, 46], [338, 46], [338, 68], [388, 68]];
	for (const [x0, x1] of WINDOWS) draw(s, within(sky, x0 + 2, x1 - 2), 1);
	for (const [x, y] of [[36, 64], [46, 64], [100, 56], [112, 56], [100, 64], [112, 64], [244, 58], [256, 58], [308, 52], [320, 52], [308, 60], [320, 60]] as P[]) loop(s, box(x, y, x + 6, y + 5), 0.6);
	// A tree, and the bus stop the bus is coming up to.
	loop(s, [...arc(212, 60, 14, 12, 160, 380, 14)], 1);
	draw(s, [[212, 72], [212, 98]], 1.2);
	draw(s, [[364, 98], [364, 58]], 1.2);
	const flag = ellipse(364, 54, 8, 8, 16);
	p.part(flag, RED, 1.1);
	p.ink(() => draw(s, [[359, 54], [369, 54]], 1.4));
	for (const [x0, x1] of WINDOWS) draw(s, [[x0 + 2, 88], [x1 - 2, 88]], 0.7);
	// The priority seat sticker on the window behind the second seat.
	const sticker = box(152, 80, 166, 94);
	p.part(sticker, BLUE, 1);
	p.ink(() => {
		dot(s, 158, 83.5, 1.2);
		draw(s, [[158, 85], [157, 89], [160, 89], [161, 92.5]], 0.8);
		draw(s, [[157, 89], [155, 92.5]], 0.8);
		draw(s, [[160, 86.5], [162.5, 87], [163.5, 92.5]], 0.7);
	});

	// The wall under the windows and the bench seat along it, split into four.
	draw(s, [[0, 103], [400, 103]], 1.2);
	for (let i = 0; i < 4; i++) {
		const x0 = 14 + i * 90;
		const x1 = x0 + 82;
		const back: P[] = [[x0 + 5, 108], [x1 - 5, 108], [x1, 113], [x1, CUSHION - 2], [x0, CUSHION - 2], [x0, 113]];
		p.part(back, SEAT, 1.4);
		const cushion: P[] = [[x0 - 2, CUSHION - 3], [x1 + 2, CUSHION - 3], [x1 + 3, CUSHION + 5], [x1 - 2, CUSHION + 8], [x0 + 2, CUSHION + 8], [x0 - 3, CUSHION + 5]];
		p.part(cushion, SEAT, 1.4);
		// The moquette: little diamonds and dashes, the way every bus seat is patterned.
		p.ink(() => {
			for (let row = 0; row < 4; row++)
				for (let col = 0; col < 6; col++) {
					const x = x0 + 9 + col * 13 + (row % 2) * 6;
					const y = 116 + row * 10;
					if (x > x1 - 6) continue;
					if ((row + col) % 2) loop(s, [[x, y - 2.5], [x + 2.5, y], [x, y + 2.5], [x - 2.5, y]], 0.7);
					else draw(s, [[x - 2.5, y + 1], [x + 2.5, y - 1]], 0.8);
				}
		});
	}
	// The base under the bench, with the heater grille.
	draw(s, [[10, CUSHION + 8], [10, FLOOR]], 1.2);
	draw(s, [[386, CUSHION + 8], [386, FLOOR]], 1.2);
	for (let i = 0; i < 4; i++) {
		const x0 = 26 + i * 90;
		loop(s, box(x0, 196, x0 + 58, 212), 1);
		for (let x = x0 + 5; x < x0 + 56; x += 5) draw(s, [[x, 198], [x, 210]], 0.6);
	}

	// The floor.
	draw(s, [[0, FLOOR], [400, FLOOR + 0.5]], 1.8);
	shade(s, box(0, FLOOR + 2, 400, 240), 0.4, 5);

	// The rail along the ceiling, the straps, and the poles down to the floor.
	p.part(capsule([[0, 34], [400, 34]], 2.4), POLE, 1.1);
	for (const x of [55, 145, 235, 325]) {
		p.ink(() => draw(s, [[x, 36], [x, 46]], 1.4));
		const handle = ellipse(x, 52, 5.5, 6.5, 14);
		p.part(handle, YELLOW, 1.3);
		p.fill(ellipse(x, 52, 3, 4, 10), PANEL);
	}
	for (const x of [100, 190, 280, 370]) {
		p.part(capsule([[x, 36], [x, FLOOR + 1]], 2.6), POLE, 1.1);
		p.part(box(x - 4, FLOOR - 3, x + 4, FLOOR + 1), STEEL, 1);
	}
	return p.done('0 0 400 240', [display]);
}

type Rider = {
	face: Face;
	top: string;
	legs: string;
	shoes: string;
	/** What the passenger has with them, drawn last. */
	extra: (p: Paint, cx: number) => void;
	/** Where each hand rests: [left, right]. */
	hands?: [P, P];
	skirt?: boolean;
};

// One passenger sitting on the bench, front-on, in the 90 x 130 cell at x0; feet on y 128.
function seated(p: Paint, x0: number, r: Rider) {
	const s = p.s;
	const cx = x0 + 45;
	const skin = r.face.skin;

	// Lower legs and shoes first, then the thighs on the cushion, the body, the arms, the head.
	for (const side of [-1, 1]) {
		const kx = cx + side * 11;
		if (!r.skirt) p.part(capsule([[kx, 84], [kx + side * 1, 120]], 5.2), r.legs, 1.3);
		else p.part(capsule([[kx, 88], [kx + side * 1, 120]], 3.6), skin, 1.2);
		p.part(ellipse(kx + side * 2.5, 124, 8.5, 4.6, 14), r.shoes, 1.3);
	}
	if (r.skirt) {
		const skirt: P[] = [[cx - 19, 66], [cx + 19, 66], [cx + 21, 88], [cx - 21, 88]];
		p.part(skirt, r.legs, 1.4);
		p.ink(() => draw(s, [[cx, 70], [cx, 87]], 0.8));
	} else {
		// Thighs coming towards us, so short, ending in round knees.
		for (const side of [-1, 1]) {
			p.part([[cx + side * 1, 66], [cx + side * 18, 66], [cx + side * 19, 80], [cx + side * 3, 80]], r.legs, 1.3);
			p.part(ellipse(cx + side * 11, 82, 8.5, 6.5, 16), r.legs, 1.3);
		}
	}
	const body: P[] = [[cx - 17, 40], [cx + 17, 40], [cx + 19, 70], [cx - 19, 70]];
	p.part([[cx - 5, 30], [cx + 5, 30], [cx + 6, 42], [cx - 6, 42]], skin, 1.1);
	p.part(body, r.top, 1.5);
	p.ink(() => {
		draw(s, arc(cx, 40, 8, 4, 10, 170, 8), 1);
		shade(s, [[cx + 8, 42], [cx + 17, 42], [cx + 19, 69], [cx + 10, 69]], -0.9, 3.2);
	});
	const [lh = [cx - 9, 72], rh = [cx + 9, 72]] = (r.hands ?? [[36, 72], [54, 72]]).map(([x, y]): P => [x0 + x, y]);
	for (const [side, hand] of [[-1, lh], [1, rh]] as const) {
		p.part(capsule([[cx + side * 16, 44], [cx + side * 21, 58], hand], 4.4), r.top, 1.2);
		p.part(ellipse(hand[0], hand[1], 4.2, 4.2, 12), skin, 1.1);
	}
	head(p, cx, 22, 11, r.face);
	r.extra(p, cx);
}

const RIDERS: Rider[] = [
	// Going off shift at the hospital: scrubs, a lanyard, and the coffee that is not working.
	{
		face: { skin: SKIN[4], hair: 'bun', eyes: 'tired', mouth: 'smile' },
		top: '#8fd0c4',
		legs: '#8fd0c4',
		shoes: WHITE,
		hands: [[38, 72], [60, 62]],
		extra: (p, cx) => {
			p.ink(() => draw(p.s, [[cx - 7, 41], [cx - 2, 54], [cx + 2, 54], [cx + 7, 41]], 0.8));
			p.part(box(cx - 4, 53, cx + 4, 62), WHITE, 1);
			p.ink(() => draw(p.s, [[cx - 2, 56], [cx + 2, 56]], 0.7));
			const cup: P[] = [[cx + 11, 51], [cx + 19, 51], [cx + 18, 63], [cx + 12, 63]];
			p.part(cup, WHITE, 1.2);
			p.part(box(cx + 10.5, 49, cx + 19.5, 52), '#c9a06a', 1);
			p.part(box(cx + 11.5, 55, cx + 18.5, 59), '#c9a06a', 0.9);
			draw(p.s, [[cx + 14, 46], [cx + 15, 43], [cx + 14, 40]], 0.6);
		},
	},
	// Back from the market: a perm, glasses, a cardigan, and leeks out of the bag.
	{
		face: { skin: SKIN[0], hair: 'perm', hairColour: GREY, glasses: true, mouth: 'smile', eyes: 'dots' },
		top: '#f2b8a8',
		legs: '#c9a06a',
		shoes: '#6f5a4c',
		skirt: true,
		hands: [[33, 68], [57, 68]],
		extra: (p, cx) => {
			for (const [x, lean] of [[cx - 5, -3], [cx + 1, 1], [cx + 6, 4]] as const) {
				p.part(capsule([[x, 64], [x + lean, 46]], 2.6), GREEN, 1);
				p.ink(() => draw(p.s, [[x + lean - 2, 46], [x + lean * 1.4, 40], [x + lean + 2, 46]], 0.8));
			}
			const bag: P[] = [[cx - 15, 62], [cx + 15, 62], [cx + 17, 84], [cx - 17, 84]];
			p.part(bag, '#e9d7a8', 1.4);
			p.ink(() => {
				for (let x = -12; x <= 12; x += 6) draw(p.s, [[cx + x, 64], [cx + x * 1.1, 82]], 0.6);
				for (let y = 68; y <= 80; y += 6) draw(p.s, [[cx - 15.5, y], [cx + 15.5, y]], 0.6);
				draw(p.s, arc(cx - 6, 62, 5, 6, 180, 360, 8), 1.1);
				draw(p.s, arc(cx + 6, 62, 5, 6, 180, 360, 8), 1.1);
			});
			for (const x of [cx - 12, cx + 12]) p.part(ellipse(x, 68, 4.2, 4.2, 12), SKIN[0], 1.1);
		},
	},
	// On the way to college: a hoodie, headphones on, eyes shut, deep in a song.
	{
		face: { skin: SKIN[2], hair: 'curly', headphones: RED, eyes: 'shut', mouth: 'flat', turn: 0.2 },
		top: '#a8d48f',
		legs: '#7fb0d8',
		shoes: WHITE,
		hands: [[40, 68], [50, 68]],
		extra: (p, cx) => {
			p.ink(() => {
				draw(p.s, arc(cx, 42, 12, 6, 10, 170, 10), 1);
				draw(p.s, [[cx - 3, 46], [cx - 4, 56]], 0.8);
				draw(p.s, [[cx + 3, 46], [cx + 4, 56]], 0.8);
				draw(p.s, [[cx + 16, 28], [cx + 13, 44], [cx + 2, 60]], 0.6);
			});
			const phone: P[] = [[cx - 6, 60], [cx + 6, 60], [cx + 6, 72], [cx - 6, 72]];
			p.part(phone, '#2d2a24', 1);
			p.fill(box(cx - 4, 62, cx + 4, 70), BLUE);
			for (const x of [cx - 6, cx + 6]) p.part(ellipse(x, 68, 3.8, 3.8, 12), SKIN[2], 1);
			// A note or two over the headphones.
			for (const [x, y] of [[cx + 22, 8], [cx + 28, 2]] as P[]) {
				dot(p.s, x, y, 1.8);
				draw(p.s, [[x + 1.6, y], [x + 1.6, y - 7], [x + 4, y - 5]], 0.8);
			}
		},
	},
	// Off to the harbour: a kufi, a grey beard, an oilskin coat, the rod, and the bait box.
	{
		face: { skin: SKIN[3], hair: 'kufi', beard: GREY, mouth: 'smile', eyes: 'dots' },
		top: YELLOW,
		legs: '#6f7f8f',
		shoes: '#3a322b',
		hands: [[38, 72], [68, 56]],
		extra: (p, cx) => {
			p.ink(() => {
				draw(p.s, [[cx, 42], [cx, 70]], 0.9);
				for (const y of [48, 56, 64]) dot(p.s, cx + 2.5, y, 0.9);
			});
			p.part(capsule([[cx + 24, 124], [cx + 22, 60], [cx + 20, -40]], 1.5), '#c9a06a', 0.9);
			p.part(ellipse(cx + 23, 92, 4, 4, 12), STEEL, 1);
			draw(p.s, [[cx + 20, -38], [cx + 26, -20], [cx + 27, 10]], 0.5);
			p.part(ellipse(cx + 23, 56, 4.2, 4.2, 12), SKIN[3], 1.1);
			const cool: P[] = box(cx - 40, 104, cx - 20, 126);
			p.part(cool, BLUE, 1.3);
			p.part(box(cx - 41, 101, cx - 19, 106), WHITE, 1.2);
		},
	},
];

function riders(): string {
	const p = new Paint(8201);
	RIDERS.forEach((r, i) => seated(p, i * 90, r));
	return p.done('0 -40 360 170');
}

// The stop button on its pole, in a 72 x 44 frame: at rest, then pushed in with the ding coming off it.
function buttons(): string {
	const p = new Paint(8301);
	const s = p.s;
	for (const [i, pushed] of [[0, false], [1, true]] as const) {
		const x = i * 72 + 36;
		p.part(box(x - 3.5, 0, x + 3.5, 44), POLE, 1.2);
		const housing: P[] = [[x - 16, 8], [x + 16, 8], [x + 19, 12], [x + 19, 32], [x + 16, 36], [x - 16, 36], [x - 19, 32], [x - 19, 12]];
		p.part(housing, STEEL, 1.8);
		const dome = ellipse(x, 22, pushed ? 9.5 : 11, pushed ? 9 : 10.5, 20);
		p.part(dome, pushed ? '#ff9a86' : RED, 1.7);
		// A little bell on the dome.
		p.ink(() => {
			loop(s, [[x - 4, 25], [x - 3.4, 19], [x, 17], [x + 3.4, 19], [x + 4, 25]], 1.2);
			dot(s, x, 26.8, 1.2);
		});
		if (!pushed) p.ink(() => shade(s, ellipse(x + 4, 26, 5, 4, 10), -0.9, 2.4));
		// The ding: two yellow sound marks on each side, dark-edged so they read on either paper.
		if (pushed)
			for (const side of [-1, 1])
				for (const k of [0, 1]) {
					const r = 24 + k * 7;
					p.part(capsule(arc(x, 22, r, r * 0.8, side < 0 ? 152 : -28, side < 0 ? 208 : 28, 6), 1.8 - k * 0.3), YELLOW, 1);
				}
	}
	return p.done('0 0 144 44');
}

write('cp-bus-inside', inside());
write('cp-bus-riders', riders());
write('cp-bus-button', buttons());
