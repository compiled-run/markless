// The glossary sketches a Term opens: a tiny page of elements, a cursor clicking a button, a highlighted value in a code line, code lines bracketed and numbered in run order, one Avatar placed three times, and the pages folder with the addresses its files make.
import { hatch, line, outline, type P, stroke, wash } from '../figures/ink/ink.ts';

export const WIDTH = 200;
export const HEIGHT = 128;

export interface Label {
	readonly key: string;
	readonly x: number;
	readonly y: number;
	readonly text: string;
	/** Degrees, so the lettering sits a little off the line like handwriting. */
	readonly tilt: number;
}

export interface Sketch {
	readonly paper: string;
	/** Paper laid over the washes, for a shape in front of them. */
	readonly cover: string;
	readonly pink: string;
	readonly hatch: string;
	readonly ink: string;
	readonly fine: string;
	readonly labels: Label[];
}

export function box(x0: number, y0: number, x1: number, y1: number, r: number): P[] {
	const pts: P[] = [];
	const corner = (cx: number, cy: number, from: number) => {
		for (let i = 0; i <= 6; i++) {
			const a = from + (i / 6) * (Math.PI / 2);
			pts.push([cx + Math.cos(a) * r, cy + Math.sin(a) * r]);
		}
	};
	corner(x1 - r, y0 + r, -Math.PI / 2);
	corner(x1 - r, y1 - r, 0);
	corner(x0 + r, y1 - r, Math.PI / 2);
	corner(x0 + r, y0 + r, Math.PI);
	return pts;
}

export const wavy = (x0: number, x1: number, y: number, lift: number): P[] =>
	Array.from({ length: 9 }, (_, i) => {
		const t = i / 8;
		return [x0 + (x1 - x0) * t, y + Math.sin(t * Math.PI * 3) * lift] as P;
	});

const tilt = (key: string, x: number, y: number, text: string, deg: number): Label => ({ key, x, y, text, tilt: deg });

/** A page with a heading bar, two lines of text and a pink button, each tagged with the element that draws it. */
function elements(): Sketch {
	const page = box(14, 8, 128, 120, 5);
	const heading = box(26, 21, 92, 33, 2);
	const button = box(26, 82, 74, 102, 6);
	const fold: P[] = [
		[112, 8],
		[128, 24],
	];
	return {
		paper: wash(page, 801, 0.4, 0.6),
		cover: '',
		pink: wash(button, 802, 1.2, 1.6),
		hatch: hatch(heading, -0.6, 1.9, 803, { cluster: 3, skip: 0.05, trim: 0.08 }),
		ink:
			outline(page, { w: 1.5, heavy: 0.7, seed: 810 }) +
			outline(heading, { w: 1.1, seed: 811 }) +
			outline(button, { w: 1.3, heavy: 0.5, seed: 812 }) +
			line(wavy(28, 110, 51, 0.7), { w: 0.95, seed: 813, over: 0.6 }) +
			line(wavy(28, 98, 62, 0.6), { w: 0.95, seed: 814, over: 0.6 }) +
			line(wavy(36, 64, 92, 0.4), { w: 0.8, seed: 815, over: 0.3 }),
		fine:
			line(fold, { w: 0.6, seed: 816, over: 0.4 }) +
			line([[96, 27], [104, 26.5], [134, 26]], { w: 0.55, seed: 817, over: 0.2 }) +
			line([[113, 57], [124, 56.6], [136, 56]], { w: 0.55, seed: 818, over: 0.2 }) +
			line([[78, 92], [104, 91], [134, 89]], { w: 0.55, seed: 819, over: 0.2 }),
		labels: [tilt('h1', 139, 30, '<h1>', -4), tilt('p', 140, 60, '<p>', 3), tilt('button', 138, 93, '<button>', -3)],
	};
}

/** A cursor pressing a pink button, a little burst where it clicks, and the onClick note that hears it. */
function events(): Sketch {
	const button = box(22, 50, 132, 90, 10);
	const tip: P = [104, 74];
	const k = 1.4;
	const cursor: P[] = (
		[
			[0, 0],
			[0, 30],
			[7.5, 23.5],
			[13, 35],
			[18, 32.5],
			[12.5, 21.5],
			[22, 21],
		] as P[]
	).map(([x, y]) => [tip[0] + x * k, tip[1] + y * k]);
	const burst = [-2.75, -2.2, -1.62, -1.05, -0.5].map((a, i) => {
		const near = 8 + (i % 2) * 2;
		const far = near + 8 + (i % 2 === 0 ? 3 : 0);
		return line(
			[
				[tip[0] + Math.cos(a) * near, tip[1] + Math.sin(a) * near],
				[tip[0] + Math.cos(a) * far, tip[1] + Math.sin(a) * far],
			],
			{ w: 1.4, seed: 840 + i, over: 0.4 },
		);
	});
	const end: P = [90, 46];
	return {
		paper: '',
		cover: wash(cursor, 821, 0.2, 0.3),
		pink: wash(button, 822, 1.4, 2),
		hatch: hatch(box(24, 82, 130, 92, 5), -0.35, 1.8, 823, { cluster: 3, skip: 0.2, trim: 0.25 }),
		ink:
			outline(button, { w: 1.6, heavy: 1, seed: 830 }) +
			outline(cursor, { w: 1.4, heavy: 0.5, seed: 831 }) +
			line(wavy(40, 80, 70, 0.5), { w: 0.9, seed: 832, over: 0.3 }) +
			burst.join(''),
		fine:
			line(
				[
					[70, 20],
					[82, 26],
					[88, 36],
					end,
				],
				{ w: 0.95, seed: 850, over: 0.4 },
			) +
			line(
				[
					[85, 40.5],
					end,
					[92.5, 40],
				],
				{ w: 0.95, seed: 851, over: 0.2 },
			),
		labels: [tilt('onclick', 14, 22, 'onClick', -5)],
	};
}

/** A printed code line with a pink highlighter swipe over the braces in it, labelled like the elements sketch. */
function values(): Sketch {
	const sheet = box(14, 8, 128, 120, 5);
	const swipe: P[] = [
		[44, 50],
		[92, 47],
		[93, 63],
		[45, 66],
	];
	return {
		paper: wash(sheet, 861, 0.4, 0.6),
		cover: '',
		pink: wash(swipe, 862, 1.4, 2.2),
		hatch: '',
		ink:
			outline(sheet, { w: 1.5, heavy: 0.7, seed: 863 }) +
			line(wavy(26, 104, 30, 0.6), { w: 0.95, seed: 864, over: 0.5 }) +
			line(wavy(26, 40, 57, 0.4), { w: 0.95, seed: 865, over: 0.3 }) +
			line([[50, 50], [47, 52], [47, 56], [44, 57], [47, 58], [47, 62], [50, 64]], { w: 1.2, seed: 866, over: 0.2 }) +
			line(wavy(54, 82, 57, 0.4), { w: 0.95, seed: 867, over: 0.3 }) +
			line([[86, 50], [89, 52], [89, 56], [92, 57], [89, 58], [89, 62], [86, 64]], { w: 1.2, seed: 868, over: 0.2 }) +
			line(wavy(98, 112, 57, 0.4), { w: 0.95, seed: 869, over: 0.3 }) +
			line(wavy(26, 96, 84, 0.6), { w: 0.95, seed: 870, over: 0.5 }) +
			line(wavy(26, 76, 102, 0.6), { w: 0.95, seed: 871, over: 0.5 }),
		fine: line([[96, 56], [112, 52], [134, 50]], { w: 0.55, seed: 872, over: 0.2 }),
		labels: [tilt('value', 138, 56, 'value', -3)],
	};
}

/** Three printed code lines held by a pen bracket, numbered in the order they run, labelled like the elements sketch. */
function instructions(): Sketch {
	const sheet = box(14, 8, 128, 120, 5);
	const rows = [36, 62, 88];
	return {
		paper: wash(sheet, 880, 0.4, 0.6),
		cover: '',
		pink: '',
		hatch: '',
		ink:
			outline(sheet, { w: 1.5, heavy: 0.7, seed: 881 }) +
			rows.map((y, i) => line(wavy(40, 112 - i * 12, y, 0.6), { w: 0.95, seed: 882 + i, over: 0.4 })).join('') +
			line([[32, 24], [26, 26], [25, 62], [21, 63], [25, 64], [26, 100], [32, 102]], { w: 1.6, seed: 886, over: 0.3 }),
		fine: line([[108, 62], [120, 61], [134, 60]], { w: 0.55, seed: 887, over: 0.2 }) + line([[118, 30], [121, 60], [118, 92]], { w: 0.7, seed: 888, over: 0.2 }) + line([[115, 87], [118, 93], [122, 87]], { w: 0.7, seed: 889, over: 0.2 }),
		labels: [tilt('one', 31, 40, '1', -4), tilt('two', 31, 66, '2', 2), tilt('three', 31, 92, '3', -3), tilt('block', 138, 66, '@{ }', -3)],
	};
}

export const ring = (cx: number, cy: number, r: number, from = 0, to = Math.PI * 2, steps = 28): P[] =>
	Array.from({ length: steps + 1 }, (_, i) => {
		const a = from + ((to - from) * i) / steps;
		return [cx + Math.cos(a) * r, cy + Math.sin(a) * r] as P;
	});

type Look = 'plain' | 'long' | 'glasses' | 'bun';

/** One round profile picture: the same frame and face every time, with its own hair. */
function avatar(cx: number, cy: number, r: number, look: Look, seed: number) {
	const frame = ring(cx, cy, r).slice(0, -1);
	const eye = (side: number) => line([[cx + side * r * 0.3, cy - 1.4], [cx + side * r * 0.3 + 0.3, cy], [cx + side * r * 0.3, cy + 1.4]], { w: Math.max(1.7, r * 0.1), seed: seed + 3 + side, over: 0.1 });
	const mouth = line(ring(cx, cy + r * 0.05, r * 0.36, Math.PI * 0.25, Math.PI * 0.75, 8), { w: 0.9, seed: seed + 6, over: 0.2 });
	let ink = outline(frame, { w: r > 16 ? 1.5 : 1.25, heavy: 0.7, seed }) + eye(-1) + eye(1) + mouth;
	let hair = '';
	if (look === 'long') {
		const band = [...ring(cx, cy, r * 0.94, Math.PI * 0.78, Math.PI * 2.22, 24), ...ring(cx, cy + r * 0.12, r * 0.66, Math.PI * 2.12, Math.PI * 0.88, 20)];
		hair = hatch(band, -0.9, 1.25, seed + 8, { cluster: 4, skip: 0.08, trim: 0.15 });
		ink += line(ring(cx, cy + r * 0.12, r * 0.66, Math.PI * 0.95, Math.PI * 2.05, 14), { w: 0.9, seed: seed + 9, over: 0.3 });
	}
	if (look === 'glasses') {
		const fringe: P[] = Array.from({ length: 9 }, (_, i) => [cx - r * 0.72 + (r * 1.44 * i) / 8, cy - r * (i % 2 === 0 ? 0.3 : 0.5)] as P);
		hair = hatch([...ring(cx, cy, r * 0.94, Math.PI * 1.18, Math.PI * 1.82, 12), ...fringe.slice().reverse()], 0.7, 1.3, seed + 8, { cluster: 3, skip: 0.1, trim: 0.15 });
		ink +=
			line(fringe, { w: 0.9, seed: seed + 9, over: 0.2 }) +
			outline(ring(cx - r * 0.3, cy + r * 0.03, r * 0.22, 0, Math.PI * 2, 12).slice(0, -1), { w: 0.85, seed: seed + 10 }) +
			outline(ring(cx + r * 0.3, cy + r * 0.03, r * 0.22, 0, Math.PI * 2, 12).slice(0, -1), { w: 0.85, seed: seed + 11 }) +
			line([[cx - r * 0.08, cy], [cx + r * 0.08, cy]], { w: 0.8, seed: seed + 12, over: 0.1 });
	}
	if (look === 'bun') {
		const bun = ring(cx, cy - r - 3.2, 4.6).slice(0, -1);
		const cap = [...ring(cx, cy, r * 0.94, Math.PI * 1.15, Math.PI * 1.85, 12), ...ring(cx, cy + r * 0.25, r * 0.8, Math.PI * 1.88, Math.PI * 1.12, 12)];
		hair = hatch(bun, 0.5, 1.2, seed + 8, { cluster: 3, skip: 0.05, trim: 0.1 }) + hatch(cap, -0.4, 1.6, seed + 13, { cluster: 3, skip: 0.15, trim: 0.2 });
		ink +=
			outline(bun, { w: 1.1, heavy: 0.4, seed: seed + 9 }) +
			line(ring(cx, cy + r * 0.25, r * 0.8, Math.PI * 1.12, Math.PI * 1.5, 7), { w: 0.95, seed: seed + 10, over: 0.2 }) +
			line(ring(cx, cy + r * 0.25, r * 0.8, Math.PI * 1.5, Math.PI * 1.88, 7), { w: 0.95, seed: seed + 11, over: 0.2 });
	}
	return { paper: wash(frame, seed + 1, 0.4, 0.5), hair, ink };
}

/** One round Avatar picture written once, and three placed copies of it, each with its own face. */
function component(): Sketch {
	const one = avatar(44, 76, 26, 'plain', 900);
	const copies = [
		avatar(170, 24, 16, 'long', 920),
		avatar(170, 66, 16, 'glasses', 940),
		avatar(170, 108, 16, 'bun', 960),
	];
	const arrows = [24, 66, 108].map((y, i) => {
		const end: P = [149, y];
		const from: P = [75, 76 + (i - 1) * 5];
		const mid: P = [112, (from[1] + y) / 2 + (i - 1) * -6];
		const back = Math.atan2(end[1] - mid[1], end[0] - mid[0]) + Math.PI;
		const barb = (turn: number): P => [end[0] + Math.cos(back + turn) * 5, end[1] + Math.sin(back + turn) * 5];
		return line([from, mid, end], { w: 0.7, seed: 980 + i, over: 0.2 }) + line([barb(0.5), end, barb(-0.5)], { w: 0.7, seed: 985 + i, over: 0.1 });
	});
	return {
		paper: one.paper + copies.map((c) => c.paper).join(''),
		cover: '',
		pink: '',
		hatch: one.hair + copies.map((c) => c.hair).join(''),
		ink: one.ink + copies.map((c) => c.ink).join(''),
		fine: arrows.join(''),
		labels: [tilt('avatar', 10, 32, '<Avatar />', -4)],
	};
}

/** A folder with its tab on the top left, the front edge drawn a little below the tab. */
function folder(x: number, y: number, w: number, h: number, seed: number) {
	const shape: P[] = [
		[x, y + h],
		[x, y],
		[x + w * 0.38, y],
		[x + w * 0.48, y + 2.6],
		[x + w, y + 2.6],
		[x + w, y + h],
	];
	const front = box(x, y + 5, x + w, y + h, 1);
	return {
		paper: wash(shape, seed, 0.4, 0.5),
		hatch: hatch(box(x + 1, y + h - 4.5, x + w - 1, y + h - 0.5, 0.5), -0.5, 1.5, seed + 1, { cluster: 3, skip: 0.1, trim: 0.15 }),
		ink: outline(shape, { w: 1.3, heavy: 0.6, seed: seed + 2 }) + line([front[front.length - 1]!, [x + w, y + 5]], { w: 0.8, seed: seed + 3, over: 0.3 }),
	};
}

/** A page with its top right corner folded down. */
function file(x: number, y: number, w: number, h: number, seed: number) {
	const shape: P[] = [
		[x, y],
		[x + w - 3.2, y],
		[x + w, y + 3.2],
		[x + w, y + h],
		[x, y + h],
	];
	return {
		paper: wash(shape, seed, 0.4, 0.5),
		ink:
			outline(shape, { w: 1.1, heavy: 0.5, seed: seed + 1 }) +
			line([[x + w - 3.2, y], [x + w - 3.2, y + 3.2], [x + w, y + 3.2]], { w: 0.6, seed: seed + 2, over: 0.1 }) +
			line([[x + 2, y + h * 0.5], [x + w - 2, y + h * 0.5]], { w: 0.5, seed: seed + 3, over: 0.1 }),
	};
}

/** A loose arrow on a slight bow, with an open head. */

function pointer(from: P, to: P, seed: number) {
	const steps = [0, 0.25, 0.5, 0.75, 1];
	const shaft = steps.map((step): P => [
		from[0] + (to[0] - from[0]) * step,
		from[1] + (to[1] - from[1]) * step - Math.sin(step * Math.PI) * 1.2,
	]);
	const barb = (lift: number): P => [to[0] - 5.5, to[1] + lift];
	return (
		stroke(shaft, { w: 1.5, seed, over: 0, wobble: 0.3 }) +
		stroke([barb(-3.4), [to[0] + 0.6, to[1]]], { w: 1.5, seed: seed + 1, over: 0 }) +
		stroke([barb(3.4), [to[0] + 0.6, to[1]]], { w: 1.5, seed: seed + 2, over: 0 })
	);
}

/** The pages folder as a tree, menu.tsui and shop/hats.tsui inside it, each file's arrow pointing at the address it makes. */
function pagesFolder(): Sketch {
	const rows = [18, 46, 74, 102];
	const pages = folder(2, rows[0]! - 7, 17, 13, 1001);
	const menu = file(17, rows[1]! - 7, 10, 13, 1011);
	const shop = folder(17, rows[2]! - 7, 15, 12, 1021);
	const hats = file(32, rows[3]! - 7, 10, 13, 1031);
	const branch = (x: number, top: number, row: number, to: number, seed: number) =>
		line([[x, top], [x - 0.3, row - 2], [x + 1.5, row], [to, row + 0.2]], { w: 0.7, seed, over: 0.2 });
	return {
		paper: pages.paper + menu.paper + shop.paper + hats.paper,
		cover: '',
		pink: '',
		hatch: pages.hatch + shop.hatch,
		ink: pages.ink + menu.ink + shop.ink + hats.ink,
		fine:
			branch(8, rows[0]! + 8, rows[1]!, 15, 1041) +
			branch(8, rows[1]! + 2, rows[2]!, 15, 1042) +
			branch(23, rows[2]! + 7, rows[3]!, 30, 1043) +
			pointer([99, rows[1]!], [138, rows[1]!], 1051) +
			pointer([110, rows[3]!], [128, rows[3]!], 1053),
		labels: [
			tilt('pages', 23, rows[0]! + 4, 'pages', -2),
			tilt('menu', 31, rows[1]! + 4, 'menu.tsui', 1),
			tilt('shop', 36, rows[2]! + 4, 'shop', -1),
			tilt('hats', 46, rows[3]! + 4, 'hats.tsui', 1),
			tilt('menu-address', 146, rows[1]! + 2, '/menu', -3),
			tilt('hats-address', 134, rows[3]! + 2, '/shop/hats', -2),
		],
	};
}

/** A request on its way to a page, stopped first at a gate: the middleware file every request passes. */
function middleware(): Sketch {
	const ground = 100;
	const left = box(86, 36, 94, ground, 1);
	const right = box(124, 36, 132, ground, 1);
	const beam = box(78, 24, 140, 36, 2);
	const page = file(160, 46, 32, 44, 1101);
	return {
		paper: page.paper,
		cover: '',
		pink: wash(beam, 1102, 0.6, 0.8),
		hatch: '',
		ink:
			outline(left, { w: 1.3, heavy: 0.5, seed: 1110 }) +
			outline(right, { w: 1.3, heavy: 0.5, seed: 1111 }) +
			outline(beam, { w: 1.4, heavy: 0.6, seed: 1112 }) +
			page.ink +
			line(wavy(166, 186, 59, 0.4), { w: 0.8, seed: 1114, over: 0.3 }) +
			line(wavy(166, 183, 68, 0.4), { w: 0.8, seed: 1115, over: 0.3 }) +
			line(wavy(166, 178, 77, 0.4), { w: 0.8, seed: 1116, over: 0.3 }),
		fine:
			line([[74, ground], [144, ground + 0.4]], { w: 0.7, seed: 1117, over: 0.3 }) +
			pointer([8, 72], [80, 72], 1118) +
			pointer([100, 72], [154, 72], 1120),
		labels: [
			tilt('request', 14, 62, '/menu', -3),
			tilt('file', 74, 116, 'middleware', -2),
			tilt('page', 164, 104, 'page', 2),
		],
	};
}

/** A swipe of highlighter under the braces of a written code line, and a loose arrow down to what they make. */
function bracesMake(x0: number, x1: number, seed: number) {
	return {
		swipe: wash([[x0, 9], [x1, 7], [x1 + 1, 26], [x0 + 1, 28]], seed, 1.2, 2),
		arrow: line([[100, 36], [102, 46], [100, 56]], { w: 1.1, seed: seed + 1, over: 0.3 }) + line([[95, 50], [100, 57], [105, 50]], { w: 1.1, seed: seed + 2, over: 0.2 }),
	};
}

/** Braces between two tags, and the words they put on the page. */
function inText(): Sketch {
	const made = bracesMake(46, 88, 1201);
	const page = box(44, 66, 156, 118, 5);
	return {
		paper: wash(page, 1204, 0.4, 0.6), cover: '', pink: made.swipe, hatch: '',
		ink: outline(page, { w: 1.5, heavy: 0.7, seed: 1205 }),
		fine: made.arrow,
		labels: [tilt('code', 24, 22, '<p>{cool}% cool</p>', -1), tilt('page', 72, 97, '40% cool', -3)],
	};
}

/** Braces after an attribute's name, and the balloon they grow. */
function inAttribute(): Sketch {
	const made = bracesMake(58, 168, 1221);
	const small = ring(62, 92, 9).slice(0, -1);
	const big = ring(142, 88, 24).slice(0, -1);
	return {
		paper: '', cover: '', pink: made.swipe + wash(small, 1224, 0.4, 0.6) + wash(big, 1225, 0.6, 0.8), hatch: '',
		ink:
			outline(small, { w: 1.3, heavy: 0.5, seed: 1226 }) + outline(big, { w: 1.5, heavy: 0.8, seed: 1227 }) +
			line([[62, 101], [60, 109], [63, 118]], { w: 0.9, seed: 1228, over: 0.2 }) + line([[142, 112], [140, 117], [143, 124]], { w: 0.9, seed: 1229, over: 0.2 }) + pointer([80, 91], [108, 90], 1230),
		fine: made.arrow,
		labels: [tilt('code', 18, 22, "style={'--cool:' + cool}", -1)],
	};
}

/** Braces after onClick, and the finger press that runs the function named in them. */
function asHandler(): Sketch {
	const press = events();
	return {
		...press,
		pink: press.pink + wash([[103, 9], [147, 7], [148, 26], [104, 28]], 1242, 1.2, 2),
		fine: '',
		labels: [tilt('code', 50, 22, 'onClick={push}', -1)],
		ink: press.ink + line([[100, 28], [101, 34], [100, 41]], { w: 1.1, seed: 1243, over: 0.3 }) + line([[95, 36], [100, 42], [105, 36]], { w: 1.1, seed: 1244, over: 0.2 }),
	};
}

export function drawing() {
	return { width: WIDTH, height: HEIGHT, elements: elements(), events: events(), values: values(), instructions: instructions(), component: component(), pagesFolder: pagesFolder(), middleware: middleware(), inText: inText(), inAttribute: inAttribute(), asHandler: asHandler() };
}
