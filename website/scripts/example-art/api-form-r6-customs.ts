// The customs desk for API routes "a form can post straight to an endpoint": the booth, the officer, the suitcase with a ferret in it, the declaration card and its tick boxes, the slot, the stamps, and the arrivals hall.
// Run from website/: node --experimental-strip-types scripts/example-art/api-form-r6-customs.ts
import { PINK, YELLOW, arc, draw, loop, shade, sheet, write } from './kit.ts';
import type { Sheet } from './kit.ts';
import { pathOf } from '../../components/figures/ink/ink.ts';
import type { P } from '../../components/figures/ink/ink.ts';
import { ellipse, roundRect } from '../../components/figures/ink/desk.ts';
import { GREEN, RED, box, finish } from './computed-chain-kit.ts';
import { part } from './storage-key2-browser.ts';

const WHITE = '#fbf8ef';
const CARD = '#f6efdc';
const HEADER = '#cfe3f0';
const FRAME = '#c9d3d9';
const SKIN = '#c98f68';
const CAP = '#7a9cc0';
const SHIRT = '#a9c7e3';
const CASE = '#9fd3c7';
const FUR = '#f1e2c4';
const MASK = '#8a6a4f';
const WOOD = '#d9a66c';
const BELT = '#8fb4d8';
const SUIT = '#b9a7cf';
const HAIR = '#4d463d';

let s: Sheet = sheet(1);
let out = '';
let place = (p: P): P => p;
let scale = 1;

const at = (pts: P[]): P[] => pts.map(place);
const fill = (poly: P[], colour: string) => void (s.wash += `<path fill="${colour}" d="${pathOf(at(poly), true)}"/>`);
const ink = (pts: P[], w = 1) => draw(s, at(pts), w * scale);
const ring = (pts: P[], w = 1.2) => loop(s, at(pts), w * scale);
const hatchIn = (poly: P[], angle = -0.9, gap = 1.8) => shade(s, at(poly), angle, gap * scale);
const spot = (x: number, y: number, r: number) => {
	const [cx, cy] = place([x, y]);
	s.ink += pathOf(ellipse(cx, cy, r * scale, r * scale * 1.1, 10), true);
};
const blot = (poly: P[]) => void (s.ink += pathOf(at(poly), true));

/** One opaque piece in dark ink on its pastel: later pieces cover earlier ones. */
function piece(poly: P[], colour: string, extra: () => void = () => {}, w = 1.2) {
	out += part(s, () => {
		fill(poly, colour);
		ring(poly, w);
		extra();
	});
}

/** Dark-ink marks drawn on top of pieces. */
function marks(extra: () => void) {
	out += part(s, extra);
}

function moveTo(dx: number, dy: number, k = 1) {
	place = ([x, y]) => [x * k + dx, y * k + dy];
	scale = k;
}

function reset() {
	place = (p) => p;
	scale = 1;
}

// The yellow airport sign with a landing plane and an arrow.
function arrivalsSign(x: number, y: number) {
	piece(roundRect(x, y, x + 40, y + 15, 2), YELLOW, () => {
		const plane: P[] = [[x + 5, y + 6], [x + 15, y + 9], [x + 19, y + 8.6], [x + 20, y + 10], [x + 16, y + 11], [x + 6, y + 8.2]];
		blot(plane);
		blot([[x + 11, y + 8], [x + 9, y + 3.5], [x + 11, y + 3.5], [x + 15, y + 8.6]]);
		blot([[x + 11, y + 9.6], [x + 9, y + 13], [x + 11, y + 13], [x + 14, y + 10]]);
		ink([[x + 4, y + 12.6], [x + 20, y + 12.6]], 0.8);
		ink([[x + 25, y + 7.5], [x + 36, y + 7.5]], 1.6);
		ink([[x + 32, y + 4], [x + 36, y + 7.5], [x + 32, y + 11]], 1.6);
	}, 1);
}

// The booth from the traveller's side: the back wall with the way through, and the counter.
function booth(): string {
	s = sheet(9101);
	out = '';
	// The back wall behind the officer: a rail and the way through.
	draw(s, [[16, 70], [184, 70]], 0.9);
	shade(s, [[16, 22], [184, 22], [184, 30], [16, 30]], -0.2, 3);
	arrivalsSign(138, 34);
	draw(s, [[148, 22], [148, 34]], 0.7);
	draw(s, [[168, 22], [168, 34]], 0.7);
	// The counter: its top edge, the far lip under the glass, the wood's grain.
	draw(s, [[2, 135], [198, 135]], 1.6);
	draw(s, [[2, 138.5], [198, 138.5]], 0.8);
	for (const [x0, x1, y] of [[8, 60, 150], [120, 190, 162], [4, 40, 214], [150, 196, 238], [60, 120, 246]] as const) draw(s, [[x0, y], [x0 + (x1 - x0) * 0.5, y + 1], [x1, y - 0.5]], 0.6);
	shade(s, [[2, 135], [198, 135], [198, 139], [2, 139]], -0.3, 2.2);
	shade(s, [[140, 245], [196, 245], [192, 249], [144, 249]], -0.4, 1.6);
	reset();
	return finish(s, '0 0 200 250', [box(0, 0, 200, 250)], out);
}

// The glass over the officer: the frame and its arched slot, the plaque, and streaks kept off his face.
function glass(): string {
	s = sheet(9201);
	out = '';
	for (const [x, y, n] of [[22, 30, 3], [160, 84, 3], [26, 96, 2]] as const)
		for (let i = 0; i < n; i++) draw(s, [[x + i * 6, y + 18], [x + i * 6 + 12, y]], i === 1 ? 1 : 0.6);
	// The plaque on the fascia.
	piece(roundRect(66, 1.5, 134, 15.5, 2), FRAME, () => {
		for (const x of [70, 130]) spot(x, 8.5, 0.9);
	}, 1.1);
	// The window frame: four bars, the bottom bar broken by the arch.
	const bars: P[][] = [box(8, 15.5, 66, 21), box(134, 15.5, 192, 21), box(8, 21, 15, 134), box(185, 21, 192, 134), box(15, 127, 58, 134), box(142, 127, 185, 134)];
	for (const bar of bars) piece(bar, FRAME, () => {}, 1.1);
	piece(box(66, 15.5, 134, 21), FRAME, () => {}, 1.1);
	// The arch cut in the glass, over the slot.
	draw(s, arc(100, 134, 42, 24, 180, 360, 28), 1.3);
	return finish(s, '0 0 200 250', [], out);
}

function eyebrow(x: number, y: number, lift: number, w = 1.6) {
	ink([[x - 4, y + lift * 0.4], [x, y - lift * 0.3], [x + 4, y - lift]], w);
}

// The officer, cut off at the counter: 0 bored, 1 suspicious, 2 refusing with the stamp up.
function officer(frame: number) {
	const lean = frame === 1 ? 3 : 0;
	const cx = 50 + lean;
	// Shoulders and shirt.
	piece([[8, 100], [12, 76], [24, 68], [40, 64], [60, 64], [76, 68], [88, 76], [92, 100]], SHIRT, () => {
		ink([[50, 66], [50, 100]], 0.8);
		hatchIn([[10, 86], [24, 86], [22, 100], [10, 100]], -0.9, 1.8);
		hatchIn([[76, 86], [90, 86], [90, 100], [78, 100]], -0.9, 1.8);
		for (const y of [80, 92]) spot(52.5, y, 0.8);
	});
	// Epaulettes and the badge.
	piece([[16, 71], [36, 65], [38, 69], [18, 75]], CAP, () => {}, 1);
	piece([[64, 65], [84, 71], [82, 75], [62, 69]], CAP, () => {}, 1);
	piece([[64, 80], [72, 79], [72, 88], [68, 91], [64, 88]], YELLOW, () => spot(68, 84.5, 1), 1);
	// Collar and tie.
	piece([[40, 64], [50, 72], [60, 64], [58, 61], [50, 66], [42, 61]], WHITE, () => {}, 1);
	piece([[47.5, 71], [52.5, 71], [54, 90], [50, 94], [46, 90]], CAP, () => {}, 1);
	// Neck and head.
	piece([[cx - 7, 54], [cx + 7, 54], [cx + 8, 66], [cx - 8, 66]], SKIN, () => hatchIn([[cx - 7, 58], [cx + 7, 58], [cx + 7, 64], [cx - 7, 64]], -0.4, 1.6), 1);
	piece(ellipse(cx, 40, 15, 17.5, 30), SKIN, () => {
		for (const side of [-1, 1]) ring(ellipse(cx + side * 15, 41, 2.6, 4, 12), 1);
	});
	// The cap: crown, band and peak, with a star.
	piece([[cx - 17, 28], [cx - 15, 16], [cx - 4, 11], [cx + 10, 11], [cx + 18, 16], [cx + 18, 28]], CAP, () => {
		hatchIn([[cx + 6, 13], [cx + 17, 16], [cx + 17, 27], [cx + 6, 27]], -0.9, 1.8);
	});
	piece([[cx - 17, 25], [cx + 18, 25], [cx + 18, 30], [cx - 17, 30]], HAIR, () => {}, 1);
	piece([[cx - 16, 30], [cx + 17, 30], [cx + 12, 34.5], [cx - 11, 34.5]], HAIR, () => {}, 1);
	const star: P[] = Array.from({ length: 10 }, (_, i) => {
		const a = (i / 10) * Math.PI * 2 - Math.PI / 2;
		const r = i % 2 ? 2 : 4.4;
		return [cx + Math.cos(a) * r, 19 + Math.sin(a) * r] as P;
	});
	piece(star, YELLOW, () => {}, 0.8);
	// The face.
	marks(() => {
		const eyeY = 41;
		if (frame === 0) {
			for (const side of [-1, 1]) {
				ink([[cx + side * 6 - 3, eyeY - 0.5], [cx + side * 6 + 3, eyeY - 0.5]], 1.3);
				spot(cx + side * 6, eyeY + 0.8, 1.1);
			}
			eyebrow(cx - 6, eyeY - 5, 0, 1.4);
			eyebrow(cx + 6, eyeY - 5, 0, 1.4);
		} else if (frame === 1) {
			spot(cx - 6, eyeY, 1.2);
			ink([[cx - 9, eyeY - 1], [cx - 3, eyeY - 1]], 1.2);
			spot(cx + 6, eyeY, 1.7);
			eyebrow(cx - 6, eyeY - 4, -1.5, 1.6);
			eyebrow(cx + 6, eyeY - 8, 3, 1.6);
		} else {
			for (const side of [-1, 1]) spot(cx + side * 6, eyeY, 1.3);
			ink([[cx - 10, eyeY - 7], [cx - 2, eyeY - 3.5]], 1.8);
			ink([[cx + 10, eyeY - 7], [cx + 2, eyeY - 3.5]], 1.8);
		}
		// Nose and moustache.
		ink([[cx, eyeY + 1], [cx - 1.5, eyeY + 7], [cx + 1.5, eyeY + 7.5]], 1);
		const droop = frame === 2 ? 2 : 0;
		blot([[cx - 11, eyeY + 12 + droop], [cx - 7, eyeY + 8.5], [cx - 1, eyeY + 9], [cx, eyeY + 10], [cx + 1, eyeY + 9], [cx + 7, eyeY + 8.5], [cx + 11, eyeY + 12 + droop], [cx + 6, eyeY + 11.5], [cx, eyeY + 12], [cx - 6, eyeY + 11.5]]);
		if (frame === 0) ink([[cx - 3, eyeY + 15], [cx + 3, eyeY + 15]], 1);
		if (frame === 1) ring(ellipse(cx + 1, eyeY + 15.5, 1.6, 1.4, 10), 0.9);
		if (frame === 2) ink(arc(cx, eyeY + 18, 4, 2.2, 200, 340, 8), 1.1);
	});
	if (frame === 2) {
		// The stamp raised in his right hand: red rubber, wooden handle and knob.
		piece(capsule([76, 100], [80, 62], 6, 5), SHIRT, () => {}, 1);
		piece(ellipse(81, 56, 6, 5.5, 18), SKIN, () => {}, 1);
		piece(roundRect(77, 34, 87, 50, 2), WOOD, () => hatchIn([[83, 35], [86, 35], [86, 49], [83, 49]], -0.9, 1.6), 1);
		piece(ellipse(82, 31, 6.5, 5.5, 18), WOOD, () => {}, 1);
		piece(box(74, 50, 90, 55), RED, () => {}, 1);
		marks(() => {
			for (const side of [-1, 1]) ink([[82 + side * 13, 40], [82 + side * 17, 38]], 1);
			ink([[82, 21], [82, 16]], 1);
		});
	}
}

function capsule(a: P, b: P, ra: number, rb: number): P[] {
	const deg = (Math.atan2(b[1] - a[1], b[0] - a[0]) * 180) / Math.PI;
	return [...arc(b[0], b[1], rb, rb, deg - 90, deg + 90, 7), ...arc(a[0], a[1], ra, ra, deg + 90, deg + 270, 7)];
}

function officers(): string {
	s = sheet(9301);
	out = '';
	for (let frame = 0; frame < 3; frame++) {
		moveTo(frame * 100, 0);
		officer(frame);
	}
	reset();
	return finish(s, '0 0 300 100', [], out);
}

// The ferret's head face-on, paws over the edge: cream fur, the brown bandit mask, a pink nose. Happy shuts its eyes.
function ferretHead(x: number, y: number, happy = false) {
	for (const side of [-1, 1]) piece(ellipse(x + side * 9.5, y - 7, 3.8, 3.6, 14), FUR, () => spot(x + side * 9.5, y - 6.6, 1.5), 1);
	piece(ellipse(x, y, 12, 10, 28), FUR, () => hatchIn([[x - 11, y + 3], [x - 6, y + 3], [x - 6, y + 9], [x - 11, y + 9]], -0.9, 1.6));
	const band: P[] = [[x - 11, y - 3.5], [x - 5, y - 6], [x, y - 4], [x + 5, y - 6], [x + 11, y - 3.5], [x + 10, y + 1.5], [x + 4, y + 1.2], [x, y - 0.5], [x - 4, y + 1.2], [x - 10, y + 1.5]];
	piece(band, MASK, () => {}, 0.9);
	piece(ellipse(x, y + 4.5, 6.5, 4.4, 18), WHITE, () => {
		for (const side of [-1, 1]) {
			ink([[x + side * 5, y + 4], [x + side * 15, y + 2.5]], 0.6);
			ink([[x + side * 5, y + 5.5], [x + side * 15, y + 6.5]], 0.6);
		}
		ink([[x - 2.5, y + 6.5], [x - 1.2, y + 7.4], [x, y + 6.4], [x + 1.2, y + 7.4], [x + 2.5, y + 6.5]], 0.8);
	}, 0.9);
	piece([[x - 2.2, y + 2.2], [x + 2.2, y + 2.2], [x, y + 4.6]], PINK, () => {}, 0.8);
	if (happy)
		marks(() => {
			for (const side of [-1, 1]) ink(arc(x + side * 5, y - 1, 2.2, 1.8, 200, 340, 6), 1.3);
		});
	else
		for (const side of [-1, 1])
			piece(ellipse(x + side * 5, y - 1.8, 2.2, 2.4, 12), HAIR, () => {}, 0.6);
	if (!happy)
		for (const side of [-1, 1]) piece(ellipse(x + side * 5 - 0.6, y - 2.6, 0.7, 0.8, 8), WHITE, () => {}, 0.2);
	for (const side of [-1, 1]) piece(ellipse(x + side * 7, y + 10.5, 3.4, 2.4, 12), FUR, () => {
		for (const t of [-1.2, 1.2]) ink([[x + side * 7 + t, y + 10], [x + side * 7 + t, y + 12]], 0.5);
	}, 0.9);
}

// The hard-shell suitcase standing on its wheels, a ferret's tail out of the zip; `peek` puts its head out at the top.
function suitcase(x: number, y: number, peek: number) {
	// The tail, out of the right-hand seam.
	piece([[x + 50, y + 44], [x + 58, y + 38], [x + 62, y + 28], [x + 60, y + 20], [x + 64, y + 24], [x + 66, y + 32], [x + 62, y + 42], [x + 52, y + 50]], FUR, () => {
		blot([[x + 60, y + 20], [x + 64, y + 24], [x + 65.5, y + 29], [x + 61.5, y + 27]]);
		for (const ty of [34, 40]) ink([[x + 58, y + ty], [x + 63, y + ty - 3]], 0.7);
	}, 1.1);
	// Handle, body, corners, wheels.
	piece(roundRect(x + 18, y - 6, x + 36, y + 4, 3), CASE, () => ring(roundRect(x + 22, y - 3, x + 32, y + 3, 2), 0.8), 1.1);
	piece(roundRect(x, y, x + 54, y + 78, 6), CASE, () => {
		ink([[x + 3, y + 8], [x + 51, y + 8]], 0.8);
		for (const rx of [x + 14, x + 27, x + 40]) ink([[rx, y + 12], [rx + 0.5, y + 72]], 0.7);
		hatchIn([[x + 42, y + 12], [x + 52, y + 12], [x + 52, y + 74], [x + 42, y + 74]], -0.9, 2);
	});
	// Travel stickers: a palm and a plane.
	piece(roundRect(x + 5, y + 46, x + 21, y + 60, 2), YELLOW, () => {
		ink([[x + 12, y + 58], [x + 13, y + 54], [x + 13.5, y + 50.5]], 1);
		for (const [dx, dy] of [[-4, 2], [4, 2], [-3, -2], [3.5, -2]] as const) ink([[x + 13.5, y + 50.5], [x + 13.5 + dx * 0.6, y + 50.5 + dy - 1.2], [x + 13.5 + dx, y + 50.5 + dy]], 0.9);
		ink(arc(x + 13, y + 59, 5, 1.2, 180, 360, 6), 0.7);
	}, 0.9);
	piece(ellipse(x + 34, y + 25, 8, 6.5, 18), PINK, () => {
		blot([[x + 28, y + 24], [x + 38, y + 25], [x + 40, y + 24.6], [x + 40.5, y + 26], [x + 30, y + 26.6]]);
		blot([[x + 33, y + 25], [x + 31, y + 20.5], [x + 33, y + 20.5], [x + 36, y + 25]]);
	}, 0.9);
	for (const wx of [x + 9, x + 45]) piece(ellipse(wx, y + 82, 4, 4, 14), HAIR, () => {}, 0.9);
	if (peek) {
		// The zip along the top pulled open, and the head out of it.
		piece([[x + 13, y + 3], [x + 41, y + 3], [x + 38, y + 7], [x + 16, y + 7]], HAIR, () => {}, 1);
		ferretHead(x + 27, y - 4, peek === 2);
	}
}

function bag(peek: number): string {
	s = sheet(9401);
	out = '';
	suitcase(4, 20, peek);
	return finish(s, '0 0 80 110', [], out);
}

// The declaration card: paper, a blue header with a little plane, four writing lines and a signature line.
function cardShape(w: number, h: number): P[] {
	return [[2, 3], [w * 0.5, 1.6], [w - 2, 2.6], [w - 1.4, h * 0.5], [w - 2.4, h - 2], [w * 0.5, h - 1.2], [2.2, h - 2.6], [1.4, h * 0.5]];
}

function card(): string {
	s = sheet(9501);
	out = '';
	const [w, h] = [120, 104];
	piece(cardShape(w, h), CARD, () => {
		hatchIn([[w - 10, 4], [w - 3, 4], [w - 3, h - 4], [w - 10, h - 4]], -0.9, 2.2);
	});
	piece([[4, 4.5], [w - 4, 4], [w - 4, 20], [4, 20.5]], HEADER, () => {}, 0.9);
	marks(() => {
		for (let i = 0; i < 4; i++) ink([[24, 36 + i * 15], [w - 14, 36 + i * 15]], 0.5);
		ink([[10, h - 10], [60, h - 10.5]], 0.6);
		ink([[12, h - 14], [16, h - 18], [19, h - 13], [23, h - 17], [26, h - 14]], 0.7);
	});
	return finish(s, `0 0 ${w} ${h}`, [], out);
}

// A tick box: empty, then ticked with a quick pen stroke that overshoots.
function boxes(): string {
	s = sheet(9601);
	out = '';
	for (let frame = 0; frame < 2; frame++) {
		const x = frame * 20;
		piece(roundRect(x + 3, 4, x + 15, 16, 1), WHITE, () => {}, 1.1);
		if (frame) marks(() => ink([[x + 5, x === 0 ? 10 : 10.5], [x + 8.5, 14.5], [x + 18.5, 1.5]], 2));
	}
	return finish(s, '0 0 40 20', [], out);
}

// The slot's tray: a pink dip in the counter under the arch, arrows either side of its words pointing under the glass.
function slot(): string {
	s = sheet(9701);
	out = '';
	const tray: P[] = [...arc(42, 4, 40, 22, 0, 180, 28)];
	piece(tray, PINK, () => {
		for (const x of [14, 70]) {
			ink([[x, 15], [x, 6.5]], 1.3);
			ink([[x - 3.5, 10], [x, 6], [x + 3.5, 10]], 1.3);
		}
	});
	return finish(s, '0 0 84 28', [], out);
}

// A rubber stamp's mark: two frames, red for refused and green for cleared.
function stamps(): string {
	s = sheet(9801);
	out = '';
	for (const [i, colour] of [[0, RED], [1, GREEN]] as const) {
		const x = i * 80;
		out += part(s, () => {
			const outer = roundRect(x + 3, 3, x + 77, 27, 4);
			s.wash += `<path fill="none" stroke="${colour}" stroke-width="2.6" d="${pathOf(outer, true)}"/>`;
			s.wash += `<path fill="none" stroke="${colour}" stroke-width="1" d="${pathOf(roundRect(x + 6.5, 6.5, x + 73.5, 23.5, 3), true)}"/>`;
			for (const [dx, dy] of [[12, 5], [60, 24], [40, 4.5], [70, 14]] as const) s.wash += `<path fill="${WHITE}" opacity=".7" d="${pathOf(ellipse(x + dx, dy, 3, 1.1, 8), true)}"/>`;
		});
	}
	return finish(s, '0 0 160 30', [], out);
}

// The arrivals hall: the doors you came through under the yellow sign, a belt barrier, and the driver behind it holding up a sign.
function hall(): string {
	s = sheet(9901);
	out = '';
	// The doors, slid open.
	draw(s, [[30, 120], [30, 30], [170, 30], [170, 120]], 1.4);
	for (const [x0, x1] of [[31, 52], [148, 169]] as const) {
		draw(s, [[x0, 32], [x0, 118], [x1, 118], [x1, 32]], 0.9);
		draw(s, [[x0 + 4, 60], [x0 + 12, 46]], 0.6);
	}
	arrivalsSign(80, 10);
	// The floor.
	draw(s, [[2, 120], [198, 120]], 1.3);
	// The driver: suit, a big grin, the sign held up at his chest.
	piece([[62, 250], [64, 134], [80, 118], [120, 118], [136, 134], [138, 250]], SUIT, () => {
		ink([[100, 122], [100, 250]], 0.8);
		hatchIn([[64, 160], [78, 160], [78, 250], [64, 250]], -0.9, 2);
		hatchIn([[122, 160], [136, 160], [136, 250], [122, 250]], -0.9, 2);
	});
	piece([[92, 118], [100, 130], [108, 118]], WHITE, () => {}, 1);
	piece([[93, 102], [107, 102], [108, 120], [92, 120]], SKIN, () => {}, 1);
	piece(ellipse(100, 84, 16, 19, 30), SKIN, () => {
		for (const side of [-1, 1]) ring(ellipse(100 + side * 16, 85, 2.6, 4, 12), 1);
	});
	const curls: P[] = Array.from({ length: 23 }, (_, i) => {
		const a = Math.PI * (1.05 + (i / 22) * 0.9);
		const r = i % 2 ? 19 : 21.5;
		return [100 + Math.cos(a) * r, 84 + Math.sin(a) * r * 1.05] as P;
	});
	piece([...curls, [117, 78], [100, 72], [83, 78]], HAIR, () => {}, 1);
	marks(() => {
		for (const side of [-1, 1]) {
			ink(arc(100 + side * 6.5, 85, 2.4, 1.8, 200, 340, 6), 1.3);
			ink([[100 + side * 9.5, 79], [100 + side * 4, 78]], 1.2);
		}
		ink([[100, 86], [98.5, 91], [101, 91.5]], 0.9);
	});
	piece([...arc(100, 94, 8, 5.5, 0, 180, 12)], WHITE, () => ink([[92.5, 94.6], [107.5, 94.6]], 0.6), 1.2);
	// The sign: a card held at the sides, thumbs in front.
	piece(capsule([70, 134], [50, 140], 6, 5.5), SUIT, () => {}, 1.1);
	piece(capsule([130, 134], [150, 140], 6, 5.5), SUIT, () => {}, 1.1);
	piece([[38, 122], [162, 120], [163, 154], [37, 156]], WHITE, () => {}, 1.4);
	for (const hx of [42, 158]) piece(ellipse(hx, 139, 5.5, 7, 16), SKIN, () => ink([[hx, 134], [hx, 143]], 0.8), 1);
	// The belt barrier in front of him.
	for (const px of [10, 190]) {
		piece(box(px - 3, 160, px + 3, 238), FRAME, () => {}, 1);
		piece(ellipse(px, 160, 5, 3, 12), FRAME, () => {}, 1);
		piece(ellipse(px, 239, 11, 3.5, 16), FRAME, () => {}, 1);
	}
	piece([[13, 166], [187, 166], [187, 174], [13, 174]], BELT, () => ink([[16, 170], [184, 170]], 0.5), 1);
	// Your suitcase, with the ferret out and pleased.
	suitcase(18, 166, 2);
	draw(s, [[2, 250], [198, 250]], 1);
	return finish(s, '0 0 200 250', [box(0, 0, 200, 250)], out);
}

// Your declaration card back in your hand, at the bottom of the arrivals picture.
function held(): string {
	s = sheet(9951);
	out = '';
	const corners: P[] = [[8, 8], [80, 3], [86, 60], [12, 66]];
	piece(capsule([4, 92], [22, 74], 9, 8), '#e9b48f', () => hatchIn([[0, 80], [14, 80], [14, 92], [0, 92]], -0.9, 1.8), 1.2);
	piece(ellipse(24, 64, 10, 8, 18), SKIN, () => {}, 1.1);
	piece(corners, CARD, () => {
		for (let i = 0; i < 3; i++) ink([[22 + i * 0.8, 40 + i * 8], [76 + i * 0.6, 37 + i * 7.6]], 0.5);
	});
	piece([[10, 9.5], [79, 5], [80, 15], [11, 19.5]], HEADER, () => {}, 0.9);
	piece(capsule([22, 74], [30, 56], 4.5, 3.6), SKIN, () => ink([[28, 58], [31, 57]], 0.6), 1.1);
	return finish(s, '0 0 90 94', [], out);
}

write('customs-booth', booth());
write('customs-held', held());
write('customs-glass', glass());
write('customs-officer', officers());
write('customs-suitcase', bag(0));
write('customs-peek', bag(1));
write('customs-card', card());
write('customs-box', boxes());
write('customs-slot', slot());
write('customs-stamp', stamps());
write('customs-hall', hall());
