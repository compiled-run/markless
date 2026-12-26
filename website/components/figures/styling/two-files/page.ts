// The shop page both files end up on: a browser sheet holding a seller's profile card and her teapot's product card, drawn front-on; shared with the inspector take.
import { arc, at, box, curve, ellipse, hatch, line, outline, shape, stroke, wash } from '../../conditionals2/pen.ts';
import type { P } from '../../conditionals2/pen.ts';
import type { File } from './model.ts';

export const PAGE_W = 1240;
/** The sheet's bottom edge: lower when each card's class is written under it. */
const BOTTOM = { labelled: 560, plain: 512 };
const BAR = 70;
const CARD = { top: 120, bottom: 470, width: 490 };
export const CARD_X: Record<File, number> = { profile: 70, product: 680 };

const loop = (pts: P[]): P[] => [...pts, pts[0] as P];

function sheetArt(y1: number) {
	const [x0, y0, x1] = [16, 12, 1206];
	const body = box(x0, y0, x1, y1, 10);
	const bar = box(x0 + 4, y0 + 4, x1 - 4, y0 + BAR, 6);
	const pill = box(150, y0 + 20, 640, y0 + 52, 16);
	const shadow: P[] = [[x1, y0 + 26], [x1 + 18, y0 + 40], [x1 + 18, y1 + 18], [x0 + 26, y1 + 18], [x0 + 12, y1], [x1, y1]];
	const dots = [52, 82, 112].map((x, i) => outline(ellipse(x, y0 + 36, 8, 8, 16), { w: 1.2, seed: 7010 + i }));
	const guides = [shape([[0, y0], [PAGE_W, y0 + 0.5]], false), shape([[x0, 0], [x0 + 0.5, y1 + 40]], false), shape([[0, y1], [PAGE_W, y1 - 0.4]], false), shape([[PAGE_W / 2, y0 + BAR], [PAGE_W / 2 + 0.5, y1]], false)].join('');
	return {
		body: shape(body),
		pill: shape(pill),
		guides,
		bar: hatch(bar, -0.95, 5.5, 7001, { cluster: 4, skip: 0.45, trim: 0.5 }),
		shadow: hatch(shadow, 1.15, 3.2, 7002, { cluster: 4, skip: 0.3, trim: 0.45 }),
		ink:
			outline(body, { w: 2.2, heavy: 1.8, seed: 7003, centre: [(x0 + x1) / 2, (y0 + y1) / 2] }) +
			stroke([[x0 + 2, y0 + BAR], [(x0 + x1) / 2, y0 + BAR + 1], [x1 - 2, y0 + BAR]], { w: 1.4, seed: 7004, over: 0.8 }) +
			outline(pill, { w: 1.1, seed: 7005 }) +
			dots.join(''),
	};
}

/** A made-up seller: round face, hair up in a bun, a smile, shoulders in a collared top, inside a round frame. */
function sellerArt(cx: number, cy: number, seed: number) {
	const frame = ellipse(cx, cy, 72, 72, 44);
	const head = ellipse(cx, cy - 8, 30, 34, 32);
	const bun = ellipse(cx + 4, cy - 50, 17, 14, 22);
	const hair: P[] = curve([[cx - 31, cy - 4], [cx - 30, cy - 30], [cx - 8, cy - 44], [cx + 18, cy - 42], [cx + 31, cy - 24], [cx + 31, cy - 4], [cx + 22, cy - 26], [cx + 2, cy - 32], [cx - 20, cy - 24], [cx - 31, cy - 4]], 4);
	const shoulders: P[] = curve([[cx - 62, cy + 46], [cx - 40, cy + 30], [cx - 12, cy + 26], [cx, cy + 30], [cx + 12, cy + 26], [cx + 40, cy + 30], [cx + 62, cy + 46]], 4);
	const collar = stroke([[cx - 14, cy + 27], [cx, cy + 44], [cx + 14, cy + 27]], { w: 1.4, seed: seed + 9, over: 0.4 });
	const eyes = [-11, 11].map((dx, i) => shape(ellipse(cx + dx, cy - 6, 3, 3.6, 10)) + stroke([[cx + dx - 6, cy - 16 - i], [cx + dx + 5, cy - 16 + i]], { w: 1.1, seed: seed + 10 + i, over: 0.3 })).join('');
	const smile = stroke(curve([[cx - 10, cy + 10], [cx, cy + 15], [cx + 10, cy + 9]], 4), { w: 1.4, seed: seed + 12, over: 0.3 });
	return {
		frame: shape(frame),
		skin: shape(head),
		hair: shape(hair) + shape(bun),
		ink:
			outline(frame, { w: 1.6, heavy: 1.2, seed: seed + 1, centre: [cx, cy] }) +
			outline(head, { w: 1.4, heavy: 1, seed: seed + 2, centre: [cx, cy] }) +
			outline(bun, { w: 1.3, seed: seed + 3 }) +
			line(loop(hair), { w: 1.2, seed: seed + 4 }) +
			line(shoulders, { w: 1.5, heavy: 1, seed: seed + 5 }) +
			collar +
			eyes +
			smile,
		tone:
			hatch(hair, 1.2, 2.4, seed + 6, { cluster: 3, skip: 0.1 }) +
			hatch(bun, 0.6, 2.4, seed + 7, { cluster: 3, skip: 0.1 }) +
			hatch([[cx + 14, cy - 30], [cx + 30, cy - 10], [cx + 24, cy + 20], [cx + 12, cy + 24]], 1.3, 3, seed + 8, { cluster: 3, skip: 0.3 }),
	};
}

/** Five rating stars under the seller's name: four inked in, the last left open. */
function starsArt(x: number, y: number, seed: number) {
	const star = (cx: number): P[] => Array.from({ length: 10 }, (_, i) => {
		const a = -Math.PI / 2 + (i * Math.PI) / 5;
		const r = i % 2 ? 6 : 14;
		return [cx + Math.cos(a) * r, y + Math.sin(a) * r];
	});
	const all = [0, 1, 2, 3, 4].map((k) => star(x + k * 34));
	return {
		full: all.slice(0, 4).map((s) => shape(s)).join(''),
		ink: all.map((s, k) => outline(s, { w: 1, seed: seed + k })).join(''),
	};
}

/** A round teapot front-on: body, lid with a knob, a spout to the left and a handle loop to the right, sitting on its shadow. */
function teapotArt(cx: number, cy: number, seed: number) {
	const body: P[] = curve([[cx - 58, cy + 6], [cx - 54, cy - 26], [cx - 30, cy - 44], [cx, cy - 48], [cx + 30, cy - 44], [cx + 54, cy - 26], [cx + 58, cy + 6], [cx + 46, cy + 36], [cx + 20, cy + 48], [cx - 20, cy + 48], [cx - 46, cy + 36], [cx - 58, cy + 6]], 5);
	const lid: P[] = [...arc(cx, cy - 46, 34, 14, Math.PI, Math.PI * 2, 14), [cx + 34, cy - 44], [cx - 34, cy - 44]];
	const knob = ellipse(cx, cy - 64, 8, 7, 14);
	const spout: P[] = [...curve([[cx - 54, cy + 22], [cx - 74, cy + 12], [cx - 88, cy - 10], [cx - 96, cy - 34]], 4), [cx - 86, cy - 38], ...curve([[cx - 84, cy - 30], [cx - 76, cy - 12], [cx - 64, cy - 2], [cx - 55, cy - 6]], 4)];
	const handle: P[] = [...curve([[cx + 54, cy - 26], [cx + 80, cy - 24], [cx + 88, cy - 4], [cx + 76, cy + 16], [cx + 50, cy + 26]], 4), ...curve([[cx + 54, cy + 12], [cx + 68, cy + 6], [cx + 72, cy - 8], [cx + 62, cy - 14], [cx + 56, cy - 12]], 4)];
	const band = stroke(curve([[cx - 56, cy - 4], [cx, cy + 4], [cx + 56, cy - 4]], 6), { w: 1.2, seed: seed + 6, over: 0.4 });
	const dots = [-30, -10, 10, 30].map((dx) => shape(ellipse(cx + dx, cy + 16 - Math.abs(dx) * 0.08, 3.2, 3.2, 10))).join('');
	return {
		fill: shape(body) + shape(lid) + shape(knob) + shape(spout) + shape(handle),
		ink:
			outline(body, { w: 1.7, heavy: 1.4, seed: seed + 1, centre: [cx, cy] }) +
			outline(lid, { w: 1.3, heavy: 0.8, seed: seed + 2 }) +
			outline(knob, { w: 1.2, seed: seed + 3 }) +
			outline(spout, { w: 1.4, heavy: 1, seed: seed + 4 }) +
			outline(handle, { w: 1.4, heavy: 1, seed: seed + 5 }) +
			band,
		dots,
		tone:
			hatch([[cx + 18, cy - 40], [cx + 52, cy - 20], [cx + 50, cy + 30], [cx + 20, cy + 44]], 1.25, 2.6, seed + 7, { cluster: 3, skip: 0.2 }) +
			hatch(ellipse(cx + 6, cy + 60, 70, 7, 24), 0.1, 2.4, seed + 8, { cluster: 4, skip: 0.2 }),
	};
}

/** One card on the page: its face, the paint its file's rule gives it, what it shows, and the ring an inspector puts round it. */
function cardArt(file: File, seed: number) {
	const x0 = CARD_X[file];
	const x1 = x0 + CARD.width;
	const { top, bottom } = CARD;
	const face = box(x0, top, x1, bottom, 18);
	const inner = box(x0 + 3, top + 3, x1 - 3, bottom - 3, 16);
	const shadow: P[] = [[x1 - 4, top + 16], [x1 + 10, top + 26], [x1 + 10, bottom + 10], [x0 + 20, bottom + 10], [x0 + 10, bottom], [x1 - 4, bottom]];
	const ring = box(x0 - 14, top - 14, x1 + 14, bottom + 14, 28);
	const detail =
		file === 'profile'
			? (() => {
				const seller = sellerArt(x0 + 118, top + 150, seed + 20);
				const stars = starsArt(x0 + 222, top + 196, seed + 40);
				const bio = [0, 1].map((k) => stroke(curve([[x0 + 214, top + 250 + k * 26], [x0 + 320, top + 251 + k * 26], [x1 - 50 - k * 70, top + 249 + k * 26]], 4), { w: 1.3, seed: seed + 50 + k, over: 0.4 })).join('');
				return { fill: seller.skin + seller.frame, dark: seller.hair, ink: seller.ink + stars.ink + bio, tone: seller.tone, solid: stars.full };
			})()
			: (() => {
				const pot = teapotArt(x0 + 124, top + 176, seed + 20);
				const tag = box(x0 + 270, top + 210, x0 + 400, top + 262, 10);
				return { fill: pot.fill, dark: '', ink: pot.ink + outline(tag, { w: 1.2, seed: seed + 30 }), tone: pot.tone, solid: pot.dots };
			})();
	return {
		file,
		face: shape(face),
		paint: wash(inner, seed + 1, 1.2, 1.4),
		pool: wash(ellipse(x1 - 90, bottom - 70, 70, 46, 24), seed + 2, 1, 3),
		shadow: hatch(shadow, 1.3, 2.4, seed + 3, { cluster: 3, skip: 0.25 }),
		edge: outline(face, { w: 1.7, heavy: 1.4, seed: seed + 4, centre: [(x0 + x1) / 2, (top + bottom) / 2] }),
		ring: outline(ring, { w: 2.8, heavy: 0.6, seed: seed + 5 }),
		...detail,
		/** Name or product, and the price line, as [x, y] baselines. */
		title: [at(x0 + (file === 'profile' ? 214 : 240)), at(top + 160)],
		price: [at(x0 + 335), at(top + 249)],
		/** The class the card's element carries, written under the card. */
		classAt: [at((x0 + x1) / 2), at(bottom + 64)],
	};
}

/** The page; `labelled` leaves room under each card for the class its element carries. */
export function pageArt(labelled: boolean) {
	const bottom = labelled ? BOTTOM.labelled : BOTTOM.plain;
	return {
		width: at(PAGE_W),
		height: at(bottom + 40),
		sheet: sheetArt(bottom),
		cards: [cardArt('profile', 7100), cardArt('product', 7200)],
	};
}
