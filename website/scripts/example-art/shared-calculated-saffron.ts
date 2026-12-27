// Saffron by the gram, for the Shared "calculate it once" take: Reza's spice stall in a covered bazaar, his brass dial scale, the scoop he pours from, his chalkboard and Fatou holding up her phone to pay.
import { YELLOW, arc, dab, dot, draw, loop, shade, sheet, write } from './kit.ts';
import type { Sheet } from './kit.ts';
import type { P } from '../../components/figures/ink/ink.ts';
import { ellipse, roundRect } from '../../components/figures/ink/desk.ts';
import { BLUE, GREEN, box, finish, onAccent } from './computed-chain-kit.ts';

const SAFFRON = '#d9503a';
const BRASS = '#e7bb55';
const TAN = '#e6c48f';
const SUMAC = '#c0607a';
const ORANGE = '#f4a259';
const PINK = '#f7a8c4';
const CREAM = '#fbf6ea';
const SLATE = '#36433d';
const REZA = '#c99068';
const FATOU = '#7a4a2e';

// A tangle of saffron threads: short red strokes, each forked at the tip like a real stigma.
function threads(s: Sheet, cx: number, cy: number, rx: number, ry: number, count: number, seed: number) {
	let n = seed;
	const rnd = () => ((n = (n * 9301 + 49297) % 233280) / 233280);
	for (let i = 0; i < count; i++) {
		const a = rnd() * Math.PI * 2;
		const r = Math.sqrt(rnd());
		const x = cx + Math.cos(a) * rx * r;
		const y = cy + Math.sin(a) * ry * r;
		const t = rnd() * Math.PI;
		const len = 2.2 + rnd() * 1.6;
		const end: P = [x + Math.cos(t) * len, y + Math.sin(t) * len * 0.6];
		draw(s, [[x, y], end], 0.75);
		draw(s, [end, [end[0] + Math.cos(t + 0.5) * 0.9, end[1] + Math.sin(t + 0.5) * 0.9]], 0.5);
	}
}

// 240 x 320: the stall. Everything that never moves, the scale's body and dial included.
function stall(): string {
	const s = sheet(9101);
	const marks: string[] = [];
	const paper: P[][] = [];

	// The awning: stripes, every other one saffron, scalloped along its edge.
	for (let i = 0; i < 12; i++) {
		const x0 = i * 20;
		if (i % 2 === 0) dab(s, [[x0, 0], [x0 + 20, 0], [x0 + 20, 16], ...arc(x0 + 10, 16, 10, 6, 0, 180, 8)], ORANGE);
	}
	marks.push(
		onAccent(s, () => {
			for (let i = 0; i < 12; i++) {
				const x0 = i * 20;
				draw(s, arc(x0 + 10, 16, 10, 6, 0, 180, 8), 1.3);
				draw(s, [[x0, 0], [x0, 16]], 0.8);
			}
		}),
	);
	draw(s, [[0, 1], [240, 1]], 1.4);

	// The stall's two posts.
	for (const x of [3, 236]) {
		loop(s, box(x - 2.5, 22, x + 2.5, 302), 1.3);
		shade(s, box(x, 22, x + 2.5, 302), -0.9, 2);
	}

	// A shelf of glass jars behind Reza, and a string of dried limes from the awning.
	draw(s, [[8, 54], [96, 54]], 1.5);
	draw(s, [[8, 57], [96, 57]], 0.8);
	for (const x of [14, 82]) draw(s, [[x, 57], [x + 4, 63]], 1);
	const jars: [number, string][] = [[20, SAFFRON], [40, SUMAC], [60, TAN], [80, YELLOW]];
	for (const [x, colour] of jars) {
		dab(s, box(x - 5, 40, x + 5, 52), colour);
		dab(s, box(x - 5, 34, x + 5, 37.5), BRASS);
	}
	marks.push(
		onAccent(s, () => {
			for (const [x] of jars) {
				loop(s, box(x - 5, 34, x + 5, 37.5), 1);
				draw(s, [[x + 3, 41], [x + 3, 50]], 0.6);
			}
		}),
	);
	for (const [x] of jars) loop(s, box(x - 7, 37.5, x + 7, 53.5), 1.2);
	draw(s, [[106, 16], [105.5, 52]], 0.8);
	const limes = [0, 1, 2].map((i) => ellipse(106, 28 + i * 9, 3.6, 4, 12));
	for (const lime of limes) dab(s, lime, TAN);
	marks.push(onAccent(s, () => limes.forEach((lime) => loop(s, lime, 1))));

	// Reza: behind the counter, older, grey at the sides, a thick grey moustache, a green apron.
	const head = ellipse(44, 82, 13, 15, 30);
	const body: P[] = [[14, 166], [16, 116], [30, 106], [58, 106], [72, 116], [74, 166]];
	const apron: P[] = [[30, 116], [58, 116], [61, 166], [27, 166]];
	const upper: P[] = [[64, 112], [72, 105], [99, 118], [94, 127]];
	const fore: P[] = [[93, 126], [100, 119], [89, 73], [81, 74]];
	const restArm: P[] = [[16, 118], [24, 114], [26, 158], [17, 160]];
	paper.push(body, upper, fore, restArm);
	dab(s, apron, GREEN);
	for (const part of [head, ellipse(30.5, 84, 2.6, 4, 10), ellipse(57.5, 84, 2.6, 4, 10), box(39, 95, 49, 106), ellipse(22, 162, 5, 3.6, 12)]) dab(s, part, REZA);
	dab(s, fore, REZA);
	loop(s, body, 1.6);
	loop(s, upper, 1.4);
	loop(s, restArm, 1.3);
	draw(s, [[92, 120], [98, 116]], 1);
	shade(s, [[62, 118], [72, 118], [74, 164], [62, 164]], -0.9, 3);
	marks.push(
		onAccent(s, () => {
			loop(s, apron, 1.4);
			draw(s, [[30, 116], [38, 106]], 1.1);
			draw(s, [[58, 116], [50, 106]], 1.1);
			draw(s, [[30, 140], [58, 140]], 0.8);
			loop(s, [[36, 142], [52, 142], [52, 154], [36, 154]], 0.9);
			loop(s, head, 1.5);
			loop(s, ellipse(30.5, 84, 2.6, 4, 10), 1);
			loop(s, ellipse(57.5, 84, 2.6, 4, 10), 1);
			draw(s, [[39, 95], [39, 105]], 1.2);
			draw(s, [[49, 95], [49, 105]], 1.2);
			// Grey hair at the sides, the crown bare, heavy brows.
			for (const side of [-1, 1])
				for (const lift of [0, 4, 8]) draw(s, [[44 + side * 12, 84 - lift], [44 + side * 15, 80 - lift], [44 + side * 13, 76 - lift]], 0.8);
			draw(s, [[35, 75], [41, 73.5]], 1.4);
			draw(s, [[47, 73.5], [53, 75]], 1.4);
			dot(s, 38.5, 79, 1.2);
			dot(s, 49.5, 79, 1.2);
			draw(s, [[43.5, 80], [42, 87], [45.5, 87.5]], 1);
			// The moustache, full and drooping at the ends, and the mouth under it.
			loop(s, [[33.5, 93], [37, 89.5], [44, 89], [51, 89.5], [54.5, 93], [51, 92], [44, 91.6], [37, 92]], 1.1);
			draw(s, [[40, 95.5], [48, 95.5]], 0.9);
			draw(s, arc(44, 73, 7, 2, 200, 340, 6), 0.6);
			loop(s, ellipse(22, 162, 5, 3.6, 12), 1.1);
			loop(s, fore, 1.3);
		}),
	);

	// The counter: a wooden top and a front of planks.
	const top = box(0, 164, 240, 172);
	dab(s, top, TAN);
	marks.push(onAccent(s, () => loop(s, top, 1.6)));
	paper.push(box(0, 172, 240, 302));
	draw(s, [[0, 302], [240, 302]], 1.7);
	// A kilim hung along the counter front: a band of diamonds between two borders.
	const kilim = box(8, 176, 172, 200);
	dab(s, kilim, PINK);
	const diamonds = Array.from({ length: 8 }, (_, i) => [[20 + i * 20, 180], [28 + i * 20, 188], [20 + i * 20, 196], [12 + i * 20, 188]] as P[]);
	for (const d of diamonds) dab(s, d, ORANGE);
	marks.push(
		onAccent(s, () => {
			loop(s, kilim, 1.3);
			draw(s, [[8, 179], [172, 179]], 0.7);
			draw(s, [[8, 197], [172, 197]], 0.7);
			for (const d of diamonds) loop(s, d, 0.9);
			for (let x = 10; x < 172; x += 5) draw(s, [[x, 200], [x, 204]], 0.5);
		}),
	);
	for (let x = 6; x < 236; x += 16) draw(s, arc(x + 6, 310, 7, 3, 200, 340, 6), 0.7);

	// The scale's body: a box on the counter with its round dial, and the column up to the pan.
	const scaleBody: P[] = [[98, 166], [100, 132], [144, 132], [146, 166]];
	dab(s, scaleBody, BRASS);
	const dial = ellipse(122, 149, 14, 14, 30);
	dab(s, dial, CREAM);
	paper.push(scaleBody);
	marks.push(
		onAccent(s, () => {
			loop(s, scaleBody, 1.6);
			loop(s, box(94, 164, 150, 167), 1.2);
			loop(s, ellipse(122, 149, 15.5, 15.5, 30), 1.3);
			loop(s, dial, 1);
			for (let g = 0; g <= 20; g++) {
				const a = (g * 15 * Math.PI) / 180;
				const long = g % 5 === 0;
				const [inner, outer] = [long ? 9.5 : 11.2, 13];
				draw(s, [[122 + Math.sin(a) * inner, 149 - Math.cos(a) * inner], [122 + Math.sin(a) * outer, 149 - Math.cos(a) * outer]], long ? 1 : 0.55);
			}
			shade(s, [[136, 134], [143, 134], [145, 164], [138, 164]], -0.9, 2.4);
			loop(s, box(118, 121, 126, 132), 1.2);
		}),
	);
	// The pan, a shallow brass dish.
	const dish: P[] = [...arc(122, 119, 27, 4, 180, 360, 14), ...arc(122, 119, 24, 6, 0, 180, 14)];
	dab(s, dish, BRASS);
	paper.push(dish);
	marks.push(
		onAccent(s, () => {
			loop(s, dish, 1.4);
			draw(s, arc(122, 119, 25, 2.4, 190, 350, 12), 0.7);
		}),
	);

	// Brass weights beside the scale, and the jar the scoop was filled from.
	const weights = [ellipse(160, 160, 6, 5, 14), ellipse(172, 161.5, 4.5, 3.6, 12), ellipse(181, 162.5, 3, 2.4, 10)];
	for (const w of weights) dab(s, w, BRASS);
	marks.push(
		onAccent(s, () => {
			for (const w of weights) loop(s, w, 1);
			draw(s, [[157, 154], [160, 151], [163, 154]], 0.9);
		}),
	);
	const jar = box(66, 140, 90, 164);
	dab(s, box(68, 150, 88, 163), SAFFRON);
	paper.push(jar);
	marks.push(onAccent(s, () => threads(s, 78, 155, 9, 6, 22, 7)));
	loop(s, jar, 1.4);
	loop(s, box(64, 134, 92, 140), 1.3);
	draw(s, [[86, 143], [86, 160]], 0.7);

	// Three open sacks on the floor: sumac, cumin and turmeric, each heaped above its rolled rim.
	const sacks: [number, string][] = [[32, SUMAC], [88, TAN], [144, YELLOW]];
	for (const [x, colour] of sacks) {
		const heap = arc(x, 236, 24, 13, 180, 360, 16);
		dab(s, [...heap, [x + 24, 238], [x - 24, 238]], colour);
		const sack: P[] = [[x - 26, 242], [x + 26, 242], [x + 29, 300], [x - 29, 300]];
		dab(s, sack, TAN);
		paper.push(sack, [...heap, [x + 24, 238], [x - 24, 238]]);
		marks.push(
			onAccent(s, () => {
				draw(s, heap, 1.2);
				for (let i = 0; i < 12; i++) dot(s, x - 16 + ((i * 7) % 32), 228 + (i % 3) * 3.5, 0.6);
				loop(s, sack, 1.5);
				loop(s, roundRect(x - 28, 235, x + 28, 244, 3.5), 1.3);
				for (const dx of [-16, -3, 11]) draw(s, [[x + dx, 250], [x + dx + 3, 296]], 0.6);
				shade(s, [[x + 13, 246], [x + 26, 246], [x + 28, 298], [x + 15, 298]], -0.9, 2.6);
			}),
		);
	}

	// Fatou: a bright headwrap and a long blue dress; her arm comes up to the phone she holds.
	const dress: P[] = [[184, 160], [226, 160], [232, 298], [174, 298]];
	const wrap: P[] = [[191, 136], [190, 124], [195, 114], [206, 110], [219, 114], [224, 124], [221, 136], [214, 132], [206, 130], [198, 132]];
	const face = ellipse(206, 143, 11, 13, 26);
	dab(s, dress, BLUE);
	dab(s, wrap, ORANGE);
	dab(s, [[196, 116], [206, 112], [216, 116], [208, 120]], PINK);
	for (const part of [face, box(201, 154, 211, 161), box(196, 296, 203, 301), box(209, 296, 216, 301)]) dab(s, part, FATOU);
	paper.push(dress, wrap, face);
	marks.push(
		onAccent(s, () => {
			loop(s, dress, 1.6);
			draw(s, [[198, 160], [206, 172], [214, 160]], 1);
			for (const [x, y] of [[220, 190], [216, 216], [224, 240], [216, 262], [222, 284], [184, 274], [192, 290]] as P[]) loop(s, ellipse(x, y, 2.6, 2.2, 8), 0.7);
			shade(s, [[216, 170], [224, 170], [230, 296], [220, 296]], -0.9, 3);
			loop(s, face, 1.4);
			loop(s, wrap, 1.4);
			draw(s, [[192, 127], [206, 120], [222, 127]], 0.8);
			draw(s, [[198, 116], [208, 124], [212, 112]], 0.7);
			draw(s, [[201, 154], [201, 160]], 1.1);
			draw(s, [[211, 154], [211, 160]], 1.1);
			dot(s, 201.5, 141, 1.2);
			dot(s, 210.5, 141, 1.2);
			draw(s, [[198.5, 137], [203, 136]], 0.9);
			draw(s, [[209, 136], [213.5, 137]], 0.9);
			draw(s, arc(206, 146, 5, 3.4, 20, 160, 8), 1);
			dot(s, 194.5, 147, 1);
			dot(s, 217.5, 147, 1);
			for (const x of [196, 209]) draw(s, [[x, 300], [x + 8, 300]], 1.6);
		}),
	);
	// Her arm up from the shoulder to the phone; the hand is drawn with the phone.
	const arm: P[] = [[184, 164], [194, 168], [194, 250], [182, 250]];
	dab(s, arm, BLUE);
	marks.push(onAccent(s, () => loop(s, arm, 1.3)));

	return finish(s, '0 0 240 320', paper, marks.join(''));
}

// 60 x 36: the brass scoop full of threads, held by Reza's fist at (10, 18), its open lip at the right.
function scoop(): string {
	const s = sheet(9201);
	const bowl: P[] = [[24, 12], [56, 10], [58, 26], [26, 28], ...arc(24, 20, 4, 8, 90, 270, 6)];
	const handle = box(10, 16, 26, 21);
	const fist = roundRect(3, 11, 17, 27, 4.5);
	dab(s, bowl, BRASS);
	dab(s, handle, BRASS);
	dab(s, ellipse(42, 13, 10, 1.2, 14), SAFFRON);
	dab(s, fist, REZA);
	const marks = onAccent(s, () => {
		loop(s, handle, 1.2);
		loop(s, bowl, 1.5);
		loop(s, ellipse(57, 18, 2.6, 8, 12), 1.1);
		threads(s, 42, 12, 12, 2.6, 18, 3);
		shade(s, [[28, 20], [56, 19], [57, 25], [28, 27]], 0.1, 2);
		loop(s, fist, 1.3);
		for (const x of [6.5, 10, 13.5]) draw(s, [[x, 13], [x, 21]], 0.8);
		draw(s, [[4, 21], [16, 21]], 0.8);
	});
	return finish(s, '0 0 60 36', [bowl, handle, fist], marks);
}

// 14 x 24: threads falling from the lip of the scoop to the pan.
function stream(): string {
	const s = sheet(9301);
	const marks = onAccent(s, () => {
		for (const [x, y, t] of [[5, 1, 1.2], [9, 4, 1.9], [4, 8, 1.4], [8.5, 11, 2.2], [5.5, 15, 1.6], [9, 18, 1.1], [4.5, 21, 2]] as [number, number, number][])
			draw(s, [[x, y], [x + Math.cos(t) * 3.4, y + Math.sin(t) * 3.4]], 1.15);
	});
	return finish(s, '0 0 14 24', [], marks.replaceAll('class="oa"', `fill="${SAFFRON}"`).replace('class="oah"', 'class="oah" opacity="0"'));
}

// 40 x 14: the heap of saffron on the pan, its foot on the bottom edge.
function heap(): string {
	const s = sheet(9401);
	const mound: P[] = [...arc(20, 14, 18, 12, 180, 360, 16)];
	dab(s, mound, SAFFRON);
	const marks = onAccent(s, () => threads(s, 20, 9, 14, 4, 30, 11));
	return finish(s, '0 0 40 14', [], marks);
}

// 30 x 30: the dial's needle, pointing at 0 with its pivot in the middle.
function needle(): string {
	const s = sheet(9501);
	const marks = onAccent(s, () => {
		draw(s, [[15, 17], [15, 4]], 1.2);
		loop(s, [[13.6, 6], [15, 2.5], [16.4, 6]], 0.8);
		dot(s, 15, 15, 1.8);
	});
	return finish(s, '0 0 30 30', [], marks.replaceAll('class="oa"', `fill="${SAFFRON}"`));
}

// 94 x 74: the chalkboard on its string, a wooden frame round dark slate.
function chalkboard(): string {
	const s = sheet(9601);
	const frame = box(2, 10, 92, 72);
	const slate = box(7, 15, 87, 67);
	dab(s, frame, TAN);
	const marks = onAccent(s, () => {
		loop(s, frame, 1.5);
		loop(s, slate, 1.2);
		for (const [x, y] of [[4.5, 12.5], [89.5, 12.5], [4.5, 69.5], [89.5, 69.5]] as P[]) dot(s, x, y, 0.8);
	});
	draw(s, [[16, 10], [47, 1], [78, 10]], 0.9);
	dot(s, 47, 1.4, 1.2);
	return finish(s, '0 0 94 74', [frame], `<path fill="${SLATE}" d="M7 15H87V67H7Z"/>${marks}`);
}

// 64 x 92: Fatou's phone, held up from below: fingers round its left edge, her thumb on the right.
function phone(): string {
	const s = sheet(9701);
	const body = roundRect(4, 2, 60, 88, 6);
	const screen = roundRect(8, 10, 56, 80, 2);
	const hand: P[] = [[19, 92], [21, 80], [32, 76], [43, 80], [45, 92]];
	const thumb = roundRect(56, 58, 63, 74, 3);
	const fingers = [roundRect(0.5, 56, 7, 64, 3), roundRect(0.5, 64, 7, 72, 3), roundRect(1, 72, 7.5, 80, 3)];
	dab(s, body, '#cfd6dc');
	for (const part of [hand, thumb, ...fingers]) dab(s, part, FATOU);
	const marks = onAccent(s, () => {
		loop(s, body, 1.5);
		loop(s, screen, 0.9);
		draw(s, [[27, 6], [37, 6]], 0.9);
		draw(s, [[27, 84.5], [37, 84.5]], 0.8);
		for (const part of [hand, thumb, ...fingers]) loop(s, part, 1.1);
	});
	return finish(s, '0 0 64 92', [body], `<path fill="${CREAM}" d="M10 10H54Q56 10 56 12V78Q56 80 54 80H10Q8 80 8 78V12Q8 10 10 10Z"/>${marks}`);
}

write('sh-saffron-stall', stall());
write('sh-saffron-scoop', scoop());
write('sh-saffron-stream', stream());
write('sh-saffron-heap', heap());
write('sh-saffron-needle', needle());
write('sh-saffron-chalkboard', chalkboard());
write('sh-saffron-phone', phone());
