// The dojo gate drawn cleaner, two fighters and big hands: a plain gate frame, one beam with three curtained doorways, the visitor and the rival large and face to face, the three hands as raised forearms, pink cards, and the yellow headband a win ties on.
// Run from website/: node --experimental-strip-types scripts/example-art/middleware-dojo-clean-1.ts
import { PINK, YELLOW, arc, dab, dot, draw, loop, shade, sheet, write } from './kit.ts';
import type { Sheet } from './kit.ts';
import { pathOf } from '../../components/figures/ink/ink.ts';
import type { P } from '../../components/figures/ink/ink.ts';
import { ellipse } from '../../components/figures/ink/desk.ts';
import { finish, frames } from './shared-kit.ts';
import { CARD, CURTAIN, GATE, GROUND, HALL_X, HAND, RIVAL, TOP, VISITOR, W } from '../../components/figures/middleware-gate-r6-dojo-a/layout.ts';

const NAME = 'middleware-dojo-clean-1';
const WOOD = '#c89464';
const PALEWOOD = '#e6c79a';
const WHITE = '#fffaf0';
const SLATE = '#9aaad3';
const BELT = '#2d2a24';
const HAIR = '#3a3330';
const KID = '#a8714a';
const SKIN = '#efc8a0';
const SWEAT = '#a9d4f0';

// Each filled shape is its own wash-then-ink layer, so a shape drawn later covers the lines under it; marks on pastels stay dark ink in both themes.
let chunks: string[] | undefined;
let base = { ink: 0, hatch: 0, wash: 0 };
function flush(s: Sheet) {
	if (!chunks) return;
	const wash = s.wash.slice(base.wash);
	const ink = s.ink.slice(base.ink);
	const hatch = s.hatch.slice(base.hatch);
	s.wash = s.wash.slice(0, base.wash);
	s.ink = s.ink.slice(0, base.ink);
	s.hatch = s.hatch.slice(0, base.hatch);
	if (wash || ink || hatch) chunks.push(wash + (hatch ? `<path class="oah" d="${hatch}"/>` : '') + (ink ? `<path class="oa" d="${ink}"/>` : ''));
}
function layered(s: Sheet, marks: () => void): string {
	chunks = [];
	base = { ink: s.ink.length, hatch: s.hatch.length, wash: s.wash.length };
	marks();
	flush(s);
	const out = chunks.join('');
	chunks = undefined;
	return out;
}

const fill = (s: Sheet, pts: P[], colour: string, w = 1.1) => {
	flush(s);
	s.wash += `<path fill="${colour}" d="${pathOf(pts, true)}"/>`;
	dab(s, pts, colour);
	loop(s, pts, w);
	flush(s);
};

/** The outline of a thick limb along a polyline, `w` half-width, round at both ends. */
function limbShape(pts: P[], w: number): P[] {
	const side = (sign: number) =>
		pts.map(([x, y], i) => {
			const [ax, ay] = pts[Math.max(0, i - 1)] ?? [x, y];
			const [bx, by] = pts[Math.min(pts.length - 1, i + 1)] ?? [x, y];
			const len = Math.hypot(bx - ax, by - ay) || 1;
			return [x - ((by - ay) / len) * w * sign, y + ((bx - ax) / len) * w * sign] as P;
		});
	const [sx, sy] = pts[0] ?? [0, 0];
	const [ex, ey] = pts[pts.length - 1] ?? [0, 0];
	const [px, py] = pts[pts.length - 2] ?? [sx, sy];
	const [qx, qy] = pts[1] ?? [ex, ey];
	const endAngle = (Math.atan2(ey - py, ex - px) * 180) / Math.PI;
	const startAngle = (Math.atan2(sy - qy, sx - qx) * 180) / Math.PI;
	return [...side(1), ...arc(ex, ey, w, w, endAngle + 90, endAngle - 90, 6), ...side(-1).reverse(), ...arc(sx, sy, w, w, startAngle + 90, startAngle - 90, 6)];
}

type Mapper = (pts: P[]) => P[];
const shift = (dx: number, dy: number): Mapper => (pts) => pts.map(([x, y]) => [dx + x, dy + y]);

// One hand in a 32 x 46 box, fingers up, its cuff's bottom middle at (16, 46); the thumb is on the left.
type Hand = 'rock' | 'paper' | 'scissors';
function hand(s: Sheet, kind: Hand, at: Mapper, skin: string, sleeve: string) {
	const limb = (pts: P[], half: number, w = 1) => fill(s, at(limbShape(pts, half)), skin, w);
	const blob = (cx: number, cy: number, rx: number, ry: number, w = 0.9) => fill(s, at(ellipse(cx, cy, rx, ry, 14)), skin, w);
	if (kind === 'rock') {
		for (const x of [9.4, 14.2, 19, 23.6]) blob(x, 13.4, 2.9, 3.2);
		fill(s, at([[6.4, 13], [26.4, 13], [27.6, 22], [26.6, 32], [22.6, 37.4], [10, 37.4], [6, 32], [5.2, 22]]), skin, 1.3);
		for (const x of [11.8, 16.6, 21.4]) draw(s, at([[x, 15.6], [x + 0.2, 21]]), 0.55);
		limb([[6.4, 30.6], [12.4, 26.8], [20, 25.8]], 3.2);
	}
	if (kind === 'paper') {
		limb([[9.4, 30], [2.6, 19.6]], 2.9);
		limb([[10.2, 20], [6.8, 3.4]], 2.6);
		limb([[15.2, 19], [15, 1.4]], 2.7);
		limb([[20.2, 19.4], [22.8, 3.2]], 2.6);
		limb([[24.2, 22], [29.2, 10]], 2.3);
		fill(s, at([[7, 18], [26, 18.4], [26.6, 28], [24, 37.4], [10, 37.4], [7, 28]]), skin, 1.3);
		draw(s, at(arc(16.6, 29, 5.4, 4.2, 200, 330, 6)), 0.55);
	}
	if (kind === 'scissors') {
		blob(20.6, 19.4, 3.1, 3);
		blob(24.8, 21.4, 2.7, 2.8);
		limb([[11.2, 20], [4.8, 1.4]], 2.7);
		limb([[15.2, 20], [22.4, 1.4]], 2.7);
		fill(s, at([[7, 19], [26.4, 20.6], [27, 28], [24, 37.4], [10, 37.4], [7, 28]]), skin, 1.3);
		limb([[7.4, 31], [14.6, 26.2], [22.6, 24.4]], 3);
	}
	fill(s, at([[9.2, 35.4], [22.8, 35.4], [23.8, 46], [8.2, 46]]), sleeve, 1.1);
}

type Face = { eyes: 'dots' | 'shut' | 'wide' | 'lids' | 'glare'; mouth: 'smile' | 'grin' | 'oh' | 'flat' | 'frown' | 'smirk' | 'grit'; look: number; brows?: 'up' | 'knit' };
function face(s: Sheet, cx: number, cy: number, f: Face) {
	for (const side of [-1, 1]) {
		const x = cx + side * 4.6 + f.look;
		if (f.eyes === 'dots') dot(s, x, cy, 1.3);
		if (f.eyes === 'shut') draw(s, arc(x, cy - 0.4, 2.4, 1.6, 200, 340, 6), 1);
		if (f.eyes === 'wide') {
			loop(s, ellipse(x, cy - 0.4, 2.4, 2.9, 12), 0.7);
			dot(s, x + f.look * 0.3, cy, 0.9);
		}
		if (f.eyes === 'lids') {
			draw(s, [[x - 2.4, cy - 1], [x + 2.4, cy - 1]], 1);
			dot(s, x + f.look * 0.3, cy + 0.2, 1);
		}
		if (f.eyes === 'glare') {
			draw(s, [[x - 2.4, cy - 1.6 + side * 0.7], [x + 2.4, cy - 1.6 - side * 0.7]], 1.1);
			dot(s, x + f.look * 0.3, cy + 0.2, 1.05);
		}
		if (f.brows === 'up') draw(s, [[x - 2.4, cy - 5.6], [x + 2.4, cy - 6.2]], 0.9);
		if (f.brows === 'knit') draw(s, [[x + side * 2.8, cy - 6], [x - side * 2.2, cy - 4.2]], 1.4);
	}
	const my = cy + 6;
	const mx = cx + f.look * 0.8;
	if (f.mouth === 'smile') draw(s, arc(mx, my - 1.6, 3.2, 2, 20, 160, 6), 1);
	if (f.mouth === 'grin') fill(s, arc(mx, my - 1.2, 4.4, 3.6, 0, 180, 10), WHITE, 0.9);
	if (f.mouth === 'oh') fill(s, ellipse(mx, my + 0.3, 2, 2.6, 12), '#8a4a3a', 0.8);
	if (f.mouth === 'flat') draw(s, [[mx - 2.6, my], [mx + 2.6, my + 0.2]], 1);
	if (f.mouth === 'frown') draw(s, arc(mx, my + 1.8, 3.1, 1.8, 200, 340, 6), 1);
	if (f.mouth === 'smirk') draw(s, [[mx - 3, my + 0.6], [mx + 0.8, my + 0.3], [mx + 3.2, my - 1.4]], 1);
	if (f.mouth === 'grit') {
		fill(s, [[mx - 4, my - 1.6], [mx + 4, my - 1.6], [mx + 3.5, my + 2.1], [mx - 3.5, my + 2.1]], WHITE, 0.8);
		draw(s, [[mx - 3.7, my + 0.3], [mx + 3.7, my + 0.3]], 0.45);
	}
}

const footShadow = (s: Sheet, cx: number, y: number, rx: number) => shade(s, ellipse(cx, y, rx, 1.8, 16), -0.5, 1.8);

// The back layer, the whole scene from y TOP to just under the ground: the ground line, the gate frame with its sign, the beam and three doorways.
const back = sheet(52001);
{
	const s = back;
	draw(s, [[0, GROUND], [90, GROUND + 0.3], [180, GROUND - 0.2], [W, GROUND]], 1.5);
	for (const x of Object.values(HALL_X)) shade(s, [[x - CURTAIN.w / 2 + 2, CURTAIN.bottom], [x + CURTAIN.w / 2 - 2, CURTAIN.bottom], [x + CURTAIN.w / 2 - 2, GROUND - 1], [x - CURTAIN.w / 2 + 2, GROUND - 1]], -0.8, 4.6);
}
const backParts = layered(back, () => {
	const s = back;
	const { left, right, post, top, beam, sign } = GATE;
	fill(s, [[left, top + beam], [left + post, top + beam], [left + post + 0.3, GROUND], [left - 0.3, GROUND]], WOOD, 1.3);
	fill(s, [[right - post, top + beam], [right, top + beam], [right + 0.3, GROUND], [right - post - 0.3, GROUND]], WOOD, 1.3);
	fill(s, [[left - 7, top], [right + 7, top], [right + 5, top + beam], [left - 5, top + beam]], WOOD, 1.4);
	draw(s, [[sign.x + 4, top + beam], [sign.x + 4, sign.y]], 0.6);
	draw(s, [[sign.x + sign.w - 4, top + beam], [sign.x + sign.w - 4, sign.y]], 0.6);
	fill(s, [[sign.x, sign.y], [sign.x + sign.w, sign.y], [sign.x + sign.w + 0.3, sign.y + sign.h], [sign.x - 0.3, sign.y + sign.h]], PALEWOOD, 1);
	const xs = Object.values(HALL_X);
	const x0 = (xs[0] ?? 0) - CURTAIN.w / 2 - 3;
	fill(s, [[x0, CURTAIN.beam], [W, CURTAIN.beam], [W, CURTAIN.top], [x0, CURTAIN.top]], WOOD, 1.3);
	for (const x of xs) {
		for (const side of [-1, 1]) draw(s, [[x + side * (CURTAIN.w / 2 - 0.6), CURTAIN.top], [x + side * (CURTAIN.w / 2 - 0.4), GROUND]], 1.1);
	}
});
write(`${NAME}-back`, finish(back, `0 ${TOP} ${W} ${GROUND + 4 - TOP}`, [], backParts));

// The curtain over a doorway, 30 x 31: one pink cloth split in the middle; the hall's address is written on it as text.
const curtain = sheet(52101);
write(
	`${NAME}-curtain`,
	finish(
		curtain,
		`0 0 ${CURTAIN.w} ${CURTAIN.bottom - CURTAIN.top}`,
		[],
		layered(curtain, () => {
			const s = curtain;
			const w = CURTAIN.w;
			const mid = w / 2;
			fill(s, [[1, 0.6], [w - 1, 0.6], [w - 1.2, 30.2], [mid + 0.6, 30], [mid, 19.4], [mid - 0.6, 30], [1.2, 30.2]], PINK, 1.2);
			draw(s, [[mid, 19.6], [mid, 29.6]], 0.7);
		}),
	),
);

// The bandana a win ties on, 40 x 14 over the visitor's head: a thin band round the forehead, a knot behind and two tails flying out.
const band = sheet(52201);
write(
	`${NAME}-band`,
	finish(
		band,
		'0 0 40 14',
		[],
		layered(band, () => {
			const s = band;
			fill(s, [[9.8, 7.2], [5.4, 3.6], [1.4, 1.8], [0.6, 3.6], [4.4, 6], [8.6, 9.2]], YELLOW, 0.8);
			fill(s, [[9.4, 8.6], [4.6, 9], [0.8, 10.8], [1.6, 12.8], [5.4, 11.4], [9.8, 10.4]], YELLOW, 0.8);
			fill(s, [[10.4, 6.2], [16, 4.3], [22.2, 3.7], [28.4, 4.3], [34, 6.2], [34.6, 9.6], [28.6, 7.9], [22.2, 7.3], [15.8, 7.9], [9.8, 9.6]], YELLOW, 1);
			fill(s, ellipse(9.8, 8.2, 1.9, 2.2, 10), YELLOW, 0.8);
		}),
	),
);

const HANDS: Hand[] = ['rock', 'paper', 'scissors'];

// The cards, 36 x 46 each: a pink card with a big hand on it.
write(
	`${NAME}-cards`,
	frames(52301, CARD.w, CARD.h, 3, (s, x, i) =>
		layered(s, () => {
			fill(s, [[x + 1.6, 1.4], [x + CARD.w - 1.4, 1.8], [x + CARD.w - 1.2, CARD.h - 1.4], [x + 1.4, CARD.h - 1.2]], PINK, 1.4);
			const k = 0.9;
			hand(s, HANDS[i] ?? 'rock', (pts) => pts.map(([px, py]) => [x + 3.6 + px * k, 2.6 + py * k]), KID, WHITE);
		}),
	),
);

// The thrown hands, 36 x 52 each: the visitor's three (his skin, white sleeve), then the rival's three mirrored to face him.
write(
	`${NAME}-hands`,
	frames(52401, HAND.w, HAND.h, 6, (s, x, i) =>
		layered(s, () => {
			const his = i >= 3;
			hand(s, HANDS[i % 3] ?? 'rock', (pts) => pts.map(([px, py]) => [x + HAND.w / 2 + (px - 16) * 1.035 * (his ? -1 : 1), HAND.h - (46 - py) * 1.035]), his ? SKIN : KID, his ? SLATE : WHITE);
		}),
	),
);

// The visitor, 64 x 88, feet at y 86, facing right. Frames: stand, walk a, walk b, show (elbow forward, the hand drawn apart), show and grin, show and frown, knocked back.
type Kid = { feet: [number, number]; lift?: [number, number]; arms: 'down' | 'swing' | 'show' | 'flail'; f: Face };
const KIDS: Kid[] = [
	{ feet: [18, 31], arms: 'down', f: { eyes: 'dots', mouth: 'smile', look: 2 } },
	{ feet: [13, 35], lift: [0, 1.5], arms: 'swing', f: { eyes: 'dots', mouth: 'smile', look: 2.2 } },
	{ feet: [17, 30], lift: [1.5, 0], arms: 'down', f: { eyes: 'dots', mouth: 'smile', look: 2.2 } },
	{ feet: [16, 33], arms: 'show', f: { eyes: 'dots', mouth: 'flat', look: 2.4, brows: 'knit' } },
	{ feet: [16, 33], arms: 'show', f: { eyes: 'shut', mouth: 'grin', look: 1.6 } },
	{ feet: [16, 33], arms: 'show', f: { eyes: 'wide', mouth: 'frown', look: 2, brows: 'up' } },
	{ feet: [14, 30], arms: 'flail', f: { eyes: 'wide', mouth: 'oh', look: 0.6, brows: 'up' } },
];
write(
	`${NAME}-visitor`,
	frames(52501, VISITOR.w, VISITOR.h, KIDS.length, (s, edge, i) => {
		const pose = KIDS[i] ?? KIDS[0];
		if (!pose) return '';
		footShadow(s, edge + VISITOR.cx, VISITOR.feet + 0.6, 15);
		return layered(s, () => {
			const at = shift(edge, 0);
			const limb = (pts: P[], half: number, colour: string, w = 1) => fill(s, at(limbShape(pts, half)), colour, w);
			const blob = (cx: number, cy: number, r: number, colour: string, w = 0.9) => fill(s, at(ellipse(cx, cy, r, r * 0.95, 14)), colour, w);
			pose.feet.forEach((fx, n) => {
				const up = pose.lift?.[n] ?? 0;
				limb([[n ? 28.6 : 19.4, 64], [fx, 80.6 - up]], 4.3, WHITE);
				fill(s, at(ellipse(fx + 1.6, 84.2 - up, 4.4, 1.9, 12)), KID, 0.9);
			});
			fill(s, at([[13, 37], [35, 37], [36.8, 52], [36, 66], [12, 66], [11.2, 52]]), WHITE, 1.4);
			draw(s, at([[18.4, 37.6], [24.4, 50]]), 0.8);
			draw(s, at([[29.6, 37.6], [24.6, 47]]), 0.8);
			fill(s, at([[11.4, 55.6], [36.6, 55.6], [36.6, 59.4], [11.4, 59.4]]), WHITE, 0.9);
			draw(s, at([[26, 59.2], [27.4, 64.4]]), 0.7);
			draw(s, at([[28, 59.2], [30.6, 63.6]]), 0.7);
			const arm = (pts: P[], open: boolean) => {
				limb(pts, 3.7, WHITE);
				const [hx, hy] = pts[pts.length - 1] ?? [0, 0];
				if (open) blob(hx, hy + 2.4, 3, KID);
			};
			if (pose.arms === 'down') {
				arm([[13.4, 40], [9.6, 50], [9, 58]], true);
				arm([[34.6, 40], [38.6, 50], [39, 58]], true);
			}
			if (pose.arms === 'swing') {
				arm([[13.4, 40], [7.4, 48], [4.4, 55]], true);
				arm([[34.6, 40], [40.4, 47.6], [44, 54]], true);
			}
			if (pose.arms === 'show') {
				arm([[13.4, 40], [9.6, 50], [9.6, 58]], true);
				limb([[34, 40.6], [43, 49.6], [VISITOR.elbow[0], VISITOR.elbow[1]]], 3.9, WHITE);
			}
			if (pose.arms === 'flail') {
				arm([[13.4, 40], [6, 32], [3, 24]], true);
				arm([[34.6, 40], [42, 33], [45, 25]], true);
			}
			fill(s, at([[21.2, 32.8], [26.8, 32.8], [26.8, 38], [21.2, 38]]), KID, 0.8);
			fill(s, at(ellipse(VISITOR.cx, 22, VISITOR.head, VISITOR.head * 0.98, 26)), KID, 1.4);
			fill(s, at([[10.4, 21], [10.8, 14], [14.4, 9.6], [20, 7.6], [27.4, 7.8], [33.6, 10.8], [37.4, 16], [37.6, 21], [35, 16.4], [32.6, 17.8], [30.4, 15], [27.6, 17.2], [25, 14.6], [22.2, 17], [19.6, 14.8], [16.8, 17.4], [14.6, 15.4], [12.6, 18]]), HAIR, 1.1);
			face(s, edge + VISITOR.cx + 1, 25, pose.f);
		});
	}),
);

// The rival, 64 x 94, feet at y 92, facing left: taller, a topknot, a slate gi with a black belt. Frames: guard (arms folded), block (palm out), show (elbow forward, the hand drawn apart), show and sweating, show and smug, stepping aside with a wave.
type Rival = { arms: 'folded' | 'block' | 'show' | 'wave'; f: Face; sweat?: boolean; nod?: number };
const RIVALS: Rival[] = [
	{ arms: 'folded', f: { eyes: 'glare', mouth: 'smirk', look: -2, brows: 'knit' } },
	{ arms: 'block', f: { eyes: 'glare', mouth: 'flat', look: -2.4, brows: 'knit' } },
	{ arms: 'show', f: { eyes: 'glare', mouth: 'flat', look: -2.4, brows: 'knit' } },
	{ arms: 'show', f: { eyes: 'wide', mouth: 'frown', look: -1.2, brows: 'up' }, sweat: true },
	{ arms: 'show', f: { eyes: 'lids', mouth: 'smirk', look: -2, brows: 'knit' } },
	{ arms: 'wave', f: { eyes: 'shut', mouth: 'smile', look: 1 }, nod: 1.6 },
];
write(
	`${NAME}-rival`,
	frames(52601, RIVAL.w, RIVAL.h, RIVALS.length, (s, edge, i) => {
		const pose = RIVALS[i] ?? RIVALS[0];
		if (!pose) return '';
		footShadow(s, edge + RIVAL.cx, RIVAL.feet + 0.6, 16);
		return layered(s, () => {
			const at = shift(edge, 0);
			const limb = (pts: P[], half: number, colour: string, w = 1.1) => fill(s, at(limbShape(pts, half)), colour, w);
			const blob = (cx: number, cy: number, r: number, w = 0.9) => fill(s, at(ellipse(cx, cy, r, r * 0.95, 14)), SKIN, w);
			for (const [hx, fx] of [[35.4, 34], [44.6, 47]] as const) {
				limb([[hx, 70], [fx, 87]], 4.6, SLATE);
				fill(s, at(ellipse(fx - 1.6, 90.2, 4.6, 1.9, 12)), SKIN, 0.9);
			}
			fill(s, at([[28, 38], [52, 38], [54, 55], [53, 72], [27, 72], [26, 55]]), SLATE, 1.5);
			draw(s, at([[34, 38.6], [40.4, 52]]), 0.8);
			draw(s, at([[46, 38.6], [40.6, 48.6]]), 0.8);
			fill(s, at([[26.4, 60], [53.6, 60], [53.6, 64], [26.4, 64]]), BELT, 0.9);
			fill(s, at([[33.4, 63.6], [36, 63.6], [33.6, 71.4], [31.2, 70.8]]), BELT, 0.7);
			const arm = (pts: P[], open: boolean) => {
				limb(pts, 3.9, SLATE);
				const [hx, hy] = pts[pts.length - 1] ?? [0, 0];
				if (open) blob(hx, hy + 2.4, 3.1);
			};
			if (pose.arms === 'folded') {
				limb([[51.6, 41], [52, 52], [33, 52.6]], 3.9, SLATE);
				blob(31, 52.4, 3.1);
				limb([[28.4, 41], [28, 55.6], [47, 55.4]], 3.9, SLATE);
				blob(49, 55, 3.1);
			}
			if (pose.arms === 'block') {
				arm([[51.6, 41], [55, 51], [55.6, 59]], true);
				limb([[28.4, 41], [17, 46], [9, 46]], 3.9, SLATE);
				hand(s, 'paper', (pts) => pts.map(([px, py]) => [edge + 8.6 - (px - 16) * 0.42, 28.6 + py * 0.42]), SKIN, SLATE);
			}
			if (pose.arms === 'show') {
				arm([[51.6, 41], [55, 51], [55.6, 59]], true);
				limb([[28.4, 41], [19.6, 50.6], [RIVAL.elbow[0], RIVAL.elbow[1]]], 4.1, SLATE);
			}
			if (pose.arms === 'wave') {
				arm([[28.4, 41], [25, 51], [24.6, 59]], true);
				limb([[51.6, 41], [58, 46], [61, 41]], 3.9, SLATE);
				blob(61.6, 37.6, 3.2);
			}
			const n = pose.nod ?? 0;
			fill(s, at([[37.2, 33 + n], [42.8, 33 + n], [42.8, 38.6], [37.2, 38.6]]), SKIN, 0.8);
			fill(s, at(ellipse(RIVAL.cx, 22 + n, RIVAL.head, RIVAL.head * 1.02, 26)), SKIN, 1.4);
			fill(s, at([[26.2, 20 + n], [27, 13 + n], [31.6, 8.6 + n], [40, 7 + n], [48.4, 8.6 + n], [53, 13 + n], [53.8, 20 + n], [50.4, 14.6 + n], [44, 13 + n], [36, 13 + n], [29.6, 14.6 + n]]), HAIR, 1.1);
			fill(s, at(ellipse(41.6, 4.4 + n, 4.4, 3.4, 16)), HAIR, 1);
			face(s, edge + RIVAL.cx - 1, 24 + n, pose.f);
			if (pose.sweat) fill(s, at([[54.6, 12 + n], [56.6, 16.6 + n], [54.6, 18.6 + n], [52.6, 16.6 + n]]), SWEAT, 0.7);
		});
	}),
);
