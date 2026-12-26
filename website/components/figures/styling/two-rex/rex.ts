// A dog park: a picket fence with a gate at each end, an owner at each gate under her file's sign, and two identical scruffy dogs called Rex tugging one stick in the middle.
import { at, box, curve, ellipse, hatch, line, outline, shape, stroke, wash } from '../../conditionals2/pen.ts';
import type { P } from '../../conditionals2/pen.ts';
import { seeded } from '../../ink/ink.ts';
import type { Owner, Scopes } from './model.ts';

export const W = 500;
export const H = 300;
const GROUND = 258;
const TOP = 46;
const FENCE = { top: 168, bottom: 236 };
const GATE: Record<Owner, number> = { ann: 56, bo: W - 56 };
const PLAY: Record<Owner, number> = { ann: 322, bo: 178 };
const HOME: Record<Owner, number> = { ann: 98, bo: W - 98 };

const loop = (pts: P[]): P[] => [...pts, pts[0] as P];

/** A ragged blob: an ellipse whose edge breaks into tufts, for scruffy fur. */
function shag(cx: number, cy: number, rx: number, ry: number, seed: number, tufts = 14): P[] {
	const rnd = seeded(seed);
	const steps = tufts * 3;
	return Array.from({ length: steps }, (_, i) => {
		const a = (i / steps) * Math.PI * 2;
		const tip = i % 3 === 1 ? 1.08 + rnd() * 0.07 : 0.97 + rnd() * 0.04;
		return [cx + Math.cos(a) * rx * tip, cy + Math.sin(a) * ry * tip] as P;
	});
}

function parkArt() {
	const sky = box(0, 0, W, GROUND);
	const ground: P[] = [[0, GROUND], [W, GROUND], [W, H], [0, H]];
	const pickets: P[][] = [];
	for (let x = 118; x < W - 126; x += 28) pickets.push([[x, FENCE.bottom], [x, FENCE.top + 7], [x + 7, FENCE.top], [x + 14, FENCE.top + 7], [x + 14, FENCE.bottom]]);
	const rails = [FENCE.top + 18, FENCE.bottom - 18].map((y, i) => stroke([[104, y], [W - 104, y + 0.5]], { w: 1.4, heavy: 0.6, seed: 6110 + i, over: 0.6 })).join('');
	const posts = (['ann', 'bo'] as const).flatMap((owner) => {
		const cx = GATE[owner];
		return [box(cx - 52, 62, cx - 44, GROUND), box(cx + 44, 62, cx + 52, GROUND)];
	});
	const tufts = Array.from({ length: 12 }, (_, k) => {
		const x = 20 + k * 41 + (k % 3) * 6;
		return stroke([[x - 4, GROUND + 1], [x - 1, GROUND - 6]], { w: 0.9, seed: 6130 + k, over: 0.2 }) + stroke([[x + 3, GROUND + 1], [x + 5, GROUND - 5]], { w: 0.9, seed: 6160 + k, over: 0.2 });
	}).join('');
	return {
		sky: shape(sky),
		guides: shape([[0, FENCE.top], [W, FENCE.top]], false) + shape([[W / 2, 40], [W / 2, GROUND]], false),
		fence: pickets.map((p) => shape(p)).join('') + posts.map((p) => shape(p)).join(''),
		fenceTone: pickets.filter((_, k) => k % 2 === 0).map((p, k) => hatch(p, 1.2, 2.6, 6170 + k, { cluster: 3, skip: 0.35, trim: 0.5 })).join(''),
		ground: hatch(ground, 2.7, 5.5, 6101, { cluster: 4, skip: 0.45, trim: 0.45 }),
		ink:
			pickets.map((p, k) => stroke(p, { w: 1.1, heavy: 0.6, seed: 6200 + k, over: 0.4 })).join('') +
			posts.map(([a, b, c, d], k) => stroke([d as P, a as P], { w: 1.2, seed: 6250 + k, over: 0.6 }) + stroke([b as P, c as P], { w: 1.6, seed: 6260 + k, over: 0.6 }) + stroke([a as P, b as P], { w: 1.1, seed: 6270 + k, over: 0.4 })).join('') +
			rails +
			tufts +
			stroke([[0, GROUND], [W, GROUND + 1]], { w: 1.8, heavy: 1, seed: 6102, over: 1 }),
	};
}

/** An owner front-on at her gate, with a lead in one hand; her sign hangs on the bar between the gate posts above her. */
function ownerArt(owner: Owner, seed: number) {
	const cx = GATE[owner];
	const head = 118;
	const ry = 15;
	const cy = head + ry;
	const neck = head + ry * 2 + 3;
	const hem = 214;
	const s = 22;
	const torso: P[] = curve([[cx - s + 6, neck], [cx - s, neck + 10], [cx - s + 1, (neck + hem) / 2], [cx - s - 2, hem], [cx, hem + 2], [cx + s + 2, hem], [cx + s - 1, (neck + hem) / 2], [cx + s, neck + 10], [cx + s - 6, neck], [cx - s + 6, neck]], 4);
	const toward = owner === 'ann' ? 1 : -1;
	const arm = (side: number): P[] => curve([[cx + side * (s - 3), neck + 4], [cx + side * (s + 5), neck + 16], [cx + side * (s + 7), neck + 46], [cx + side * (s + 2), neck + 48], [cx + side * (s - 2), neck + 20], [cx + side * (s - 3), neck + 4]], 3);
	const hand = (side: number): P[] => ellipse(cx + side * (s + 4.5), neck + 51, 4.5, 5, 12);
	const leg = (side: number): P[] => [[cx + side * 2, hem - 2], [cx + side * 12, hem - 2], [cx + side * 11, GROUND - 6], [cx + side * 3, GROUND - 6]];
	const shoe = (side: number): P[] => ellipse(cx + side * 9, GROUND - 4, 9.5, 4.5, 14);
	const face = ellipse(cx, cy, 13, ry, 28);
	const eyes = [-5, 5].map((d, i) => shape(ellipse(cx + d, cy - 2, 1.6, 2, 8)) + stroke([[cx + d - 3.5, cy - 7 + i * 0.6], [cx + d + 3, cy - 7.5]], { w: 0.9, seed: seed + 30 + i, over: 0.2 })).join('');
	const pucker = outline(ellipse(cx, cy + 8, 2.4, 2.2, 10), { w: 0.9, seed: seed + 32 });
	const smile = stroke(curve([[cx - 5, cy + 7], [cx, cy + 9.5], [cx + 5, cy + 7]], 3), { w: 0.9, seed: seed + 33, over: 0.2 });
	const handAt: P = [cx + toward * (s + 4.5), neck + 55];
	const lead = curve([handAt, [handAt[0] + toward * 6, neck + 74], [handAt[0] + toward * 3, neck + 92], [handAt[0] + toward * 9, neck + 100]], 6);
	const clip = box(handAt[0] + toward * 9 - 3, neck + 99, handAt[0] + toward * 9 + 3, neck + 107, 1.5);
	const hair: P[] =
		owner === 'ann'
			? curve([[cx - 16, cy + 8], [cx - 17, cy - 10], [cx - 8, head - 4], [cx + 8, head - 4], [cx + 17, cy - 10], [cx + 16, cy + 8], [cx + 11, cy + 8], [cx + 12, cy - 8], [cx, head + 4], [cx - 12, cy - 8], [cx - 11, cy + 8], [cx - 16, cy + 8]], 3)
			: curve([[cx - 14, head + 8], [cx - 13, head - 6], [cx, head - 12], [cx + 13, head - 6], [cx + 14, head + 8], [cx - 14, head + 8]], 4);
	const fold = owner === 'bo' ? box(cx - 15, head + 3, cx + 15, head + 10, 2) : [];
	const scarf: P[] = owner === 'ann' ? [[cx - 15, neck - 2], [cx + 15, neck - 2], [cx + 14, neck + 6], [cx + 6, neck + 7], [cx + 9, neck + 30], [cx + 2, neck + 30], [cx - 1, neck + 7], [cx - 14, neck + 6]] : [];
	const braids = owner === 'bo' ? [-1, 1].map((side, i) => line(curve([[cx + side * 13, cy - 4], [cx + side * 16, cy + 8], [cx + side * 15, cy + 22], [cx + side * 17, cy + 30]], 4), { w: 2.4, seed: seed + 40 + i })).join('') : '';
	const pink = owner === 'ann' ? scarf : loop(curve([[cx - 14, head + 8], [cx - 13, head - 6], [cx, head - 12], [cx + 13, head - 6], [cx + 14, head + 8]], 4));
	const sign = box(cx - 50, 62, cx + 50, 100, 3);
	const bar = stroke([[cx - 54, 56], [cx + 54, 56.5]], { w: 2.2, heavy: 1, seed: seed + 50, over: 0.4 });
	const strings = [-36, 36].map((d, i) => stroke([[cx + d, 56], [cx + d, 62]], { w: 0.8, seed: seed + 51 + i, over: 0.2 })).join('');
	const bubbleX = cx + toward * 66;
	const bubble: P[] = [...curve([[bubbleX - 28, 120], [bubbleX - 31, 108], [bubbleX, 100], [bubbleX + 31, 108], [bubbleX + 28, 120], [bubbleX, 127]], 6), [bubbleX - toward * 14, 126], [cx + toward * 13, cy + 6], [bubbleX - toward * 22, 123]];
	const whistle = [0, 1, 2].map((k) => stroke([[cx + toward * (10 + k * 1.5), cy + 6 - k * 5], [cx + toward * (18 + k * 2), cy + 2 - k * 8]], { w: 0.9, seed: seed + 60 + k, over: 0.2 })).join('');
	return {
		owner,
		fill: [torso, arm(-1), arm(1), leg(-1), leg(1), face, hand(-1), hand(1)].map((p) => shape(p)).join(''),
		dark: shape(shoe(-1)) + shape(shoe(1)) + (owner === 'ann' ? shape(hair) : '') + eyes,
		pink: shape(pink) + (owner === 'bo' ? shape(fold) : ''),
		ink:
			outline(torso, { w: 1.4, heavy: 1, seed: seed + 1, centre: [cx, (neck + hem) / 2] }) +
			line(loop(arm(-1)), { w: 1.2, heavy: 0.8, seed: seed + 2 }) +
			line(loop(arm(1)), { w: 1.2, heavy: 0.8, seed: seed + 3 }) +
			line(loop(leg(-1)), { w: 1.2, heavy: 0.8, seed: seed + 4 }) +
			line(loop(leg(1)), { w: 1.2, heavy: 0.8, seed: seed + 5 }) +
			outline(face, { w: 1.3, heavy: 0.9, seed: seed + 6 }) +
			line(loop(hand(-1)), { w: 1, seed: seed + 7 }) +
			line(loop(hand(1)), { w: 1, seed: seed + 8 }) +
			(owner === 'bo' ? outline(pink, { w: 1.2, heavy: 0.8, seed: seed + 9 }) + outline(fold, { w: 1.1, seed: seed + 10 }) + braids : outline(scarf, { w: 1.1, seed: seed + 9 })) +
			line(lead, { w: 1.6, heavy: 0.6, seed: seed + 11 }) +
			outline(clip, { w: 0.9, seed: seed + 12 }) +
			bar +
			strings +
			outline(sign, { w: 1.4, heavy: 1, seed: seed + 13 }),
		calm: smile,
		pucker,
		tone: hatch([[cx + s - 9, neck + 4], [cx + s, neck + 8], [cx + s + 1, hem], [cx + s - 12, hem]], 1.1, 2.6, seed + 14, { cluster: 3, skip: 0.2, trim: 0.3 }) + hatch(leg(1), 1.2, 2.4, seed + 15, { cluster: 3, skip: 0.15 }),
		shadow: hatch(ellipse(cx + 4, GROUND + 2, 30, 5, 20), 0.15, 2.2, seed + 16, { cluster: 4, skip: 0.2 }),
		sign: shape(sign),
		signGrain: hatch(sign, 0.04, 3.4, seed + 17, { cluster: 4, skip: 0.5, trim: 0.6, bow: 0.4 }),
		bubble: shape(bubble),
		bubbleInk: outline(bubble, { w: 1.2, heavy: 0.6, seed: seed + 18 }) + whistle,
		hit: shape(box(cx - 40, head - 16, cx + 40, GROUND + 4)),
		fileText: [at(cx), at(77)],
		ruleText: [at(cx), at(94)],
		callText: [at(bubbleX), at(117.5)],
		ring: { cx: at(cx), cy: at((head - 16 + GROUND + 4) / 2) },
	};
}

/** One Rex in local units, facing left, feet at the origin: a wire-haired terrier standing with the stick in its mouth, or sitting. */
function dogPose(pose: 'stand' | 'sit', seed: number) {
	const leg = (x: number, top: number): P[] => [[x - 5, top], [x + 5, top], [x + 5.5, -2], [x + 2, 0], [x - 6, 0], [x - 5, -2]];
	if (pose === 'stand') {
		return {
			body: shag(4, -46, 34, 16, seed + 1, 16),
			head: shag(-40, -72, 17, 15, seed + 2, 10),
			beard: shag(-56, -63, 11, 8, seed + 3, 7),
			legs: [leg(-22, -36), leg(-11, -36), leg(20, -36), leg(31, -36)],
			tail: curve([[34, -56], [44, -68], [42, -82]], 5),
			ear: curve([[-38, -88], [-28, -86], [-25, -72], [-31, -68], [-38, -88]], 3),
			brow: curve([[-52, -81], [-46, -84], [-40, -81]], 3),
			eye: [-46, -76] as P,
			nose: [-66, -68] as P,
			tagAt: [-28, -58] as P,
		};
	}
	return {
		body: shag(10, -26, 24, 24, seed + 1, 12),
		head: shag(-14, -82, 17, 15, seed + 2, 9),
		beard: shag(-30, -73, 11, 8, seed + 3, 6),
		legs: [leg(-14, -40), leg(-3, -40)],
		tail: curve([[32, -6], [44, -4], [52, -10]], 5),
		ear: curve([[-12, -98], [-2, -96], [1, -82], [-5, -78], [-12, -98]], 3),
		brow: curve([[-26, -91], [-20, -94], [-14, -91]], 3),
		eye: [-20, -86] as P,
		nose: [-40, -78] as P,
		tagAt: [-8, -64] as P,
	};
}

/** A pose placed in the park: x is where its feet stand, flip turns it to face right. */
function dogArt(pose: 'stand' | 'sit', x: number, flip: boolean, seed: number) {
	const p = dogPose(pose, seed);
	const put = ([px, py]: P): P => [x + (flip ? -px : px), GROUND + py];
	const all = (pts: P[]) => pts.map(put);
	const body = all(p.body);
	const head = all(p.head);
	const beard = all(p.beard);
	const legs = p.legs.map(all);
	const ear = all(p.ear);
	const [ex, ey] = put(p.eye);
	const [nx, ny] = put(p.nose);
	const [tx, ty] = put(p.tagAt);
	const tag = box(tx - 30, ty + 5, tx + 30, ty + 29, 7);
	const ring = ellipse(tx, ty + 2, 3, 3, 10);
	const collar = stroke([put([p.tagAt[0] - 6, p.tagAt[1] - 12]), put([p.tagAt[0] + 2, p.tagAt[1] - 2])], { w: 3, seed: seed + 9, over: 0.3 });
	const fur = [0, 1, 2, 3, 4].map((k) => {
		const top = pose === 'stand' ? -54 : -38 + k * 3;
		return stroke(all([[-14 + k * 8, top], [-11 + k * 8, top + 7]]), { w: 0.7, seed: seed + 20 + k, over: 0.2 });
	}).join('');
	const belly = all(pose === 'stand' ? p.body.filter((q) => q[1] > -46) : p.body.filter((q) => q[0] > 10));
	return {
		fill: [body, head, beard, ...legs, ear].map((q) => shape(q)).join(''),
		ink:
			legs.map((q, i) => line(loop(q), { w: 1.1, heavy: 0.7, seed: seed + 30 + i })).join('') +
			outline(body, { w: 1.4, heavy: 1.1, seed: seed + 4 }) +
			outline(head, { w: 1.3, heavy: 0.9, seed: seed + 5 }) +
			outline(beard, { w: 1, seed: seed + 6 }) +
			line(all(p.tail), { w: 2.2, heavy: 0.8, seed: seed + 7 }) +
			outline(ear, { w: 1.1, seed: seed + 8 }) +
			stroke(all(p.brow), { w: 1.6, seed: seed + 15, over: 0.3 }) +
			collar +
			fur,
		dark: shape(ellipse(ex, ey, 1.8, 2.2, 8)) + shape(ellipse(nx, ny, 3, 2.4, 10)) + shape(ear),
		tone: hatch(belly, 1.3, 2.4, seed + 10, { cluster: 3, skip: 0.25 }),
		shadow: hatch(ellipse(x + (flip ? -4 : 4), GROUND + 2, pose === 'stand' ? 40 : 28, 4.5, 20), 0.12, 2.2, seed + 11, { cluster: 4, skip: 0.2 }),
		tag: shape(tag) + shape(ring),
		tagInk: outline(tag, { w: 1.1, heavy: 0.7, seed: seed + 12 }) + outline(ring, { w: 0.8, seed: seed + 13 }),
		tagWash: wash(tag, seed + 14, 1, 1.5),
		nameText: [at(tx), at(ty + 15.5)],
		classText: [at(tx), at(ty + 25.5)],
		tagCentre: [at(tx), at(ty + 17)],
	};
}

/** Both Rexes: each standing at the stick and sitting at its owner's gate, the run between them, and the stick held or dropped. */
function dogsArt() {
	const dog = (owner: Owner, seed: number) => {
		const flip = owner === 'bo';
		return {
			owner,
			play: dogArt('stand', PLAY[owner], flip, seed),
			home: dogArt('sit', HOME[owner], flip, seed + 100),
			run: at(PLAY[owner] - HOME[owner]),
		};
	};
	const held = curve([[W / 2 - 22, GROUND - 65], [W / 2, GROUND - 63], [W / 2 + 22, GROUND - 65]], 4);
	const dropped = curve([[W / 2 - 24, GROUND - 3], [W / 2, GROUND - 4], [W / 2 + 24, GROUND - 2]], 4);
	const twig = (run: P[], seed: number) => line(run, { w: 3.2, heavy: 1, seed, over: 0.3 }) + stroke([run[Math.floor(run.length / 2)] as P, [(run[Math.floor(run.length / 2)] as P)[0] + 4, (run[Math.floor(run.length / 2)] as P)[1] - 7]], { w: 1.2, seed: seed + 1, over: 0.2 });
	return {
		ann: dog('ann', 6500),
		bo: dog('bo', 6700),
		stick: twig(held, 6900),
		dropped: twig(dropped, 6910),
	};
}

/** The whole figure, frozen into two-rex.art.ts; the added classes come from the compiler. */
export function drawing(scopes: Scopes) {
	return {
		width: at(W),
		height: at(H),
		view: [0, at(TOP), at(W), at(H - TOP)].join(' '),
		scopes,
		park: parkArt(),
		owners: { ann: ownerArt('ann', 6300), bo: ownerArt('bo', 6400) },
		dogs: dogsArt(),
	};
}
