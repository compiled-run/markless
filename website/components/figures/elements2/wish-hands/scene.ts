// First person at a table: your two fists hold the willow stick out of its packet, the open packet lies beyond them, and a mug of tea waits on the left.
import { seeded } from '../../ink/ink.ts';
import { at, compact, curve, ellipse, hatch, line, offset, outline, shape, stroke, wash } from './pen.ts';
import { brokenHalf, brush, eye, face, halftone, heart, move, place, sparkle, specks, star5, willow } from './print.ts';
import type { P } from './print.ts';

export const W = 1000;
export const H = 640;
const TOP = 96;
const TABLE = 150;
/** The stick's axis, and where each fist holds it. */
const STICK_Y = 360;
const FISTS: readonly [number, number] = [370, 630];
const MID = 500;
const ENDS: readonly [number, number] = [246, 754];
const R = 15;
/** How far the middle drops at each bend step before it gives. */
const SAGS = [0, 4, 8, 12];
/** The angle each half hangs at once snapped, about its fist. */
const SNAPPED = (14 * Math.PI) / 180;

const turnAbout = (c: P, a: number) => ([x, y]: P): P => [c[0] + (x - c[0]) * Math.cos(a) - (y - c[1]) * Math.sin(a), c[1] + (x - c[0]) * Math.sin(a) + (y - c[1]) * Math.cos(a)];

/** The stick bowed by `sag`: the fists stay put, the middle drops and the ends lift. */
function bowed(sag: number): P[] {
	return Array.from({ length: 25 }, (_, i): P => {
		const x = ENDS[0] + ((ENDS[1] - ENDS[0]) * i) / 24;
		const dx = (x - MID) / (MID - FISTS[0]);
		return [x, STICK_Y + sag * (1 - dx * dx) + Math.sin(i * 1.7) * 1.2];
	});
}

const NODES = [0.08, 0.37, 0.63, 0.93];

function stickPoses() {
	return SAGS.map((sag, k) => {
		const run = bowed(sag);
		const s = willow(run, R, 7100, NODES);
		const c: P = [MID, STICK_Y + sag];
		const strain =
			k < 2
				? ''
				: line([[c[0] - 6, c[1] + R * 0.5], [c[0] - 1, c[1] + R * 0.9], [c[0] + 4, c[1] + R * 0.6]], { w: 0.9, seed: 7150 + k, over: 0.3 }) +
					(k < 3
						? ''
						: [-8, -4, 0, 4, 8].map((dx, i) => stroke([[c[0] + dx, c[1] + R * 0.85], [c[0] + dx * 1.3 + (i % 2 ? 2 : -2), c[1] + R + 5 + (i % 2) * 3]], { w: 1.1, seed: 7160 + i, over: 0.2 })).join('') +
						line([[c[0] - 3, c[1] - R * 0.9], [c[0] + 1, c[1] - R * 0.2], [c[0] - 2, c[1] + R * 0.5]], { w: 0.8, seed: 7170, over: 0.2 }));
		return { key: `p${k}`, fill: s.fill, tone: s.tone, sheen: s.sheen, pale: s.pale, ink: s.ink + s.marks + s.cores + strain };
	});
}

/** The two halves after the snap, each hanging from its fist with a splintered end toward the other. */
function halvesArt() {
	return ([0, 1] as const).map((side) => {
		const fist: P = [FISTS[side], STICK_Y];
		const run = Array.from({ length: 13 }, (_, i): P => {
			const x = side === 0 ? ENDS[0] + ((MID - 9 - ENDS[0]) * i) / 12 : ENDS[1] - ((ENDS[1] - MID - 9) * i) / 12;
			return [x, STICK_Y + Math.sin((side === 0 ? i : 24 - i) * 1.7) * 1.2];
		});
		const h = brokenHalf(move(run, turnAbout(fist, side === 0 ? SNAPPED : -SNAPPED)), R, 7200 + side * 50, side === 0 ? [0.16, 0.74] : [0.14, 0.74]);
		return { fill: h.fill, inner: h.inner, tone: h.tone, sheen: h.sheen, pale: h.pale, ink: h.ink + h.marks + h.cores, pivot: [at(fist[0]), at(fist[1])] as P };
	});
}

/** One fist from the back, knuckles away from you, thumb laid along the stick toward the middle; the right is the left mirrored. */
function fistArt(side: 0 | 1) {
	const x0 = FISTS[side]!;
	const flip = side === 0 ? 1 : -1;
	const to = ([u, v]: P): P => [x0 + u * flip, STICK_Y + v];
	const m = (pts: P[]) => move(pts, to);
	const seed = 7300 + side * 100;
	const back: P[] = curve(
		[
			[-66, -16], [-58, -32], [-46, -35], [-38, -29], [-30, -42], [-16, -45], [-8, -36], [0, -47], [14, -48], [21, -38], [27, -45], [40, -43], [50, -30], [54, -12], [62, -7], [86, -9], [100, -4], [104, 4],
			[98, 12], [80, 16], [56, 26], [40, 46], [28, 70], [-18, 140], [-52, 260], [-66, 420], [-166, 420], [-150, 260], [-104, 128], [-76, 56], [-74, 14], [-66, -16],
		],
		4,
	);
	const nail: P[] = curve([[84, -6], [96, -5], [101, 2], [96, 7], [86, 6], [84, -6]], 4);
	const sleeve: P[] = curve([[-30, 196], [-40, 260], [-50, 430], [-196, 430], [-186, 300], [-176, 226], [-120, 208], [-66, 198], [-30, 196]], 5);
	const cuffBand: P[] = curve([[-30, 196], [-34, 236], [-110, 246], [-182, 262], [-176, 226], [-120, 208], [-66, 198], [-30, 196]], 5);
	const knuckles: P[][] = [[-52, -30], [-23, -40], [7, -42], [33, -38]].map(([u, v]) => curve([[u - 7, v + 5], [u, v + 2], [u + 7, v + 5]], 3));
	const valleys: P[][] = [[-38, -29], [-8, -36], [21, -38]].map(([u, v]) => [[u, v], [u + 1, v + 9]]);
	const tendons: P[][] = [[-48, -22], [-20, -30], [8, -32], [32, -28]].map(([u, v], i) => curve([[u, v + 10], [u - 6 - i * 2, v + 40], [u - 16 - i * 6, v + 74]], 4));
	const shade: P[] = [[-74, 14], [-66, -16], [-50, -6], [-40, 40], [-30, 80], [-30, 130], [-60, 200], [-104, 128], [-76, 56]];
	const underThumb: P[] = [[44, 22], [60, 18], [82, 13], [98, 12], [80, 18], [58, 26], [42, 34]];
	const rib = Array.from({ length: 9 }, (_, k) => {
		const u = -176 + k * 17;
		return [[u + 4, 214 + (k < 6 ? -k * 1.6 : 0)], [u + 2, 258 + k * -1.2]] as P[];
	});
	return {
		skin: shape(m(back)),
		wash: wash(m(curve([[-70, 0], [-56, -20], [-40, 10], [-36, 70], [-50, 140], [-90, 170], [-100, 110], [-80, 50], [-70, 0]], 4)), seed + 12, 2, 3),
		nail: shape(m(nail)),
		sleeve: shape(m(sleeve)),
		tone:
			hatch(m(shade), side === 0 ? 1.15 : 2, 2.8, seed + 1, { cluster: 4, skip: 0.25, trim: 0.35 }) +
			hatch(m(underThumb), side === 0 ? 2.6 : 0.5, 1.8, seed + 2, { cluster: 3, skip: 0.1 }) +
			hatch(m([[-60, -26], [40, -40], [48, -26], [-58, -14]]), side === 0 ? 0.3 : 2.84, 3.4, seed + 3, { cluster: 3, skip: 0.55, trim: 0.4 }),
		sleeveTone: hatch(m(sleeve), side === 0 ? 1.2 : 1.94, 2.6, seed + 4, { cluster: 4, skip: 0.2, trim: 0.25 }) + hatch(m(cuffBand), side === 0 ? 2.3 : 0.84, 2.2, seed + 5, { cluster: 3, skip: 0.3 }),
		ink:
			outline(m(back), { w: 1.9, heavy: 1.4, seed: seed + 6 }) +
			outline(m(nail), { w: 0.9, seed: seed + 10 }) +
			line(m(curve([[50, 30], [62, 22], [76, 19]], 3)), { w: 0.7, seed: seed + 11, over: 0.3 }) +
			knuckles.map((k, i) => line(m(k), { w: 0.9, seed: seed + 20 + i, over: 0.3 })).join('') +
			valleys.map((v, i) => stroke(m(v), { w: 1.1, seed: seed + 30 + i, over: 0.2 })).join('') +
			tendons.map((t, i) => line(m(t), { w: 0.45, seed: seed + 40 + i, over: 0.2, wobble: 0.6 })).join(''),
		sleeveInk:
			line(m(curve([[-30, 196], [-66, 198], [-120, 208], [-176, 226], [-186, 300]], 5)), { w: 2, heavy: 1.2, seed: seed + 50 }) +
			line(m([[-30, 196], [-40, 260], [-50, 430]]), { w: 2, heavy: 1, seed: seed + 51 }) +
			line(m(curve([[-34, 236], [-110, 246], [-182, 262]], 4)), { w: 1.1, seed: seed + 52 }) +
			rib.map((r, i) => stroke(m(r), { w: 0.7, seed: seed + 60 + i, over: 0 })).join(''),
		pivot: [at(x0), at(STICK_Y)] as P,
	};
}

/** The mug of tea on the left, cut so a frog can sit in the tea between its back and its front lip. */
function mugArt() {
	const cx = 165;
	const rim = 206;
	const base = 304;
	const body: P[] = [...curve([[cx - 52, rim], [cx - 50, rim + 50], [cx - 46, base - 6]], 5), ...curve([[cx - 46, base - 6], [cx, base + 8], [cx + 46, base - 6]], 6).slice(1), ...curve([[cx + 46, base - 6], [cx + 50, rim + 50], [cx + 52, rim]], 5).slice(1)];
	const top = ellipse(cx, rim, 52, 13, 44);
	const tea = ellipse(cx, rim + 2, 45, 10, 24);
	const handle: P[] = [...offset(curve([[cx - 50, rim + 18], [cx - 82, rim + 22], [cx - 86, rim + 50], [cx - 70, rim + 72], [cx - 48, rim + 76]], 5), 6), ...offset(curve([[cx - 50, rim + 18], [cx - 82, rim + 22], [cx - 86, rim + 50], [cx - 70, rim + 72], [cx - 48, rim + 76]], 5), -6).reverse()];
	const lip: P[] = curve([[cx - 52, rim], [cx - 36, rim + 10], [cx, rim + 13.5], [cx + 36, rim + 10], [cx + 52, rim]], 6);
	const lipBand: P[] = [...lip, ...offset(lip, -3).reverse()];
	const shadow = ellipse(cx + 34, base + 2, 78, 13, 22);
	const shadeSide: P[] = [[cx + 18, rim + 12], [cx + 52, rim], [cx + 50, rim + 50], [cx + 46, base - 6], [cx + 22, base + 4]];
	return {
		shadow: hatch(shadow, 0.05, 1.9, 7401, { cluster: 4, skip: 0.15, trim: 0.3 }) + hatch(ellipse(cx + 20, base + 1, 50, 7, 16), 1.2, 1.6, 7402, { cluster: 3, skip: 0.1 }),
		sheet: shape(body) + shape(top) + shape(handle),
		tea: shape(tea),
		teaTone: hatch(ellipse(cx + 8, rim + 4, 34, 6, 16), 0.2, 1.8, 7403, { cluster: 3, skip: 0.3 }),
		tone: hatch(shadeSide, 1.3, 2.2, 7404, { cluster: 4, skip: 0.2, trim: 0.3 }) + hatch(handle, 0.9, 2.4, 7405, { cluster: 3, skip: 0.3 }),
		ink: outline(body, { w: 1.7, heavy: 1.4, seed: 7406 }, false) + outline(top, { w: 1.4, seed: 7407 }) + outline(tea, { w: 0.7, seed: 7408 }) + outline(handle, { w: 1.4, heavy: 1, seed: 7409 }),
		lip: shape(lipBand),
		lipInk: line(lip, { w: 1.4, heavy: 1, seed: 7410 }),
	};
}

/** What the wish brings: a frog in a tiny crown sits up in the tea, holding the rim, and tea splashes out. */
function frogArt() {
	const cx = 165;
	const head: P[] = curve([[cx - 40, 156], [cx - 42, 132], [cx - 30, 114], [cx, 108], [cx + 30, 114], [cx + 42, 132], [cx + 40, 156]], 6);
	const eyes = [-1, 1].map((d) => ellipse(cx + d * 22, 108, 14, 13, 16));
	const pupils = [-1, 1].map((d) => ellipse(cx + d * 21, 110, 3.6, 3.8, 10));
	const crown: P[] = [[cx - 14, 96], [cx - 16, 78], [cx - 8, 88], [cx, 72], [cx + 8, 88], [cx + 16, 78], [cx + 14, 96]];
	const hand = (d: number): P[][] => [-1, 0, 1].map((k) => curve([[cx + d * 34 + k * 5, 148], [cx + d * 36 + k * 8, 158], [cx + d * 37 + k * 9.5, 166]], 3));
	const pads = [-1, 1].flatMap((d) => [-1, 0, 1].map((k) => ellipse(cx + d * 37 + k * 9.5, 167, 3, 2.6, 8)));
	const spots = [[-18, 128, 5], [12, 122, 4], [26, 140, 4.5], [-28, 146, 3.5]].map(([u, v, r]) => ellipse(cx + u!, v!, r!, r! * 0.8, 9));
	const drops = [[100, 116, -0.6], [226, 104, 0.6], [238, 136, 0.9], [92, 150, -1], [150, 62, -0.2], [196, 70, 0.3]].map(([x, y, a]) => {
		const tip: P = [x! + Math.sin(a!) * 9, y! - Math.cos(a!) * 9];
		return [...ellipse(x!, y!, 4, 4, 8).slice(0, 5), tip];
	});
	const puddle: P[] = curve([[40, 236], [66, 230], [96, 236], [100, 248], [74, 254], [46, 252], [40, 236]], 5);
	return {
		skin: shape(head) + eyes.map((e) => shape(e)).join(''),
		wash: wash(head, 7501, 2, 2.5) + eyes.map((e, i) => wash(e, 7502 + i, 1.5, 1.5)).join(''),
		tone: hatch([[cx - 40, 156], [cx - 42, 134], [cx - 20, 140], [cx + 20, 142], [cx + 42, 134], [cx + 40, 156]], 0.3, 1.8, 7504, { cluster: 4, skip: 0.15 }),
		spots: spots.map((s) => shape(s)).join(''),
		whites: eyes.map((e) => shape(ellipse(e[0]![0] - 14, 108, 10, 9.5, 14))).join(''),
		pupils: pupils.map((p) => shape(p)).join(''),
		crown: shape(crown),
		ink:
			outline(head, { w: 1.5, heavy: 1.2, seed: 7505 }, false) +
			eyes.map((e, i) => outline(e, { w: 1.3, seed: 7506 + i })).join('') +
			line(curve([[cx - 30, 134], [cx - 10, 140], [cx + 14, 139], [cx + 28, 133], [cx + 32, 128]], 5), { w: 1.3, seed: 7508, over: 0.4 }) +
			[-1, 1].map((d) => stroke([[cx + d * 5, 124], [cx + d * 5.5, 125.5]], { w: 2, seed: 7509 + d, over: 0 })).join('') +
			outline(crown, { w: 1.1, seed: 7512 }) +
			[-8, 0, 8].map((u, i) => outline(ellipse(cx + u, 90 - (i === 1 ? 4 : 0), 1.8, 1.8, 6), { w: 0.8, seed: 7513 + i })).join(''),
		hands: [-1, 1].map((d) => hand(d).map((f) => shape([...offset(f, 3), ...offset(f, -3).reverse()])).join('')).join('') + pads.map((p) => shape(p)).join(''),
		handInk: [-1, 1].map((d, j) => hand(d).map((f, i) => line([...offset(f, 3), ...offset(f, -3).reverse()], { w: 0.9, seed: 7520 + j * 5 + i, over: 0.2 })).join('')).join('') + pads.map((p, i) => outline(p, { w: 0.7, seed: 7540 + i })).join(''),
		drops: drops.map((d) => shape(d)).join('') + shape(puddle),
		dropInk: drops.map((d, i) => outline(d, { w: 0.8, seed: 7550 + i })).join('') + outline(puddle, { w: 0.9, seed: 7560 }),
		pivot: [at(cx), at(216)] as P,
		shift: `translate(0 ${at(56)})`,
	};
}

/** The empty packet lying open beyond your hands: carnival lettering, the cream wave with its faces and halftone, the eye, the empty window and the torn cellophane. */
function packetArt() {
	const to = place(752, 238, -0.09, 0.8);
	const m = (pts: P[]) => move(pts, to);
	const front: P[] = curve([[-198, -52], [0, -53], [198, -51], [200, 0], [199, 52], [0, 53], [-199, 52], [-201, 0], [-198, -52]], 4);
	const flap: P[] = [[-199, -40], [-246, -30], [-252, 26], [-199, 40]];
	const wave: P[] = [...curve([[-76, 53], [-18, 14], [56, -14], [140, -24], [200, -38]], 6), ...curve([[200, 6], [140, 16], [82, 30], [40, 53]], 6)];
	const window: P[] = curve([[-166, 8], [-20, 6], [-14, 14], [-16, 38], [-22, 44], [-166, 44], [-172, 38], [-174, 14], [-166, 8]], 4);
	const groove: P[] = curve([[-160, 26], [-110, 22], [-60, 27], [-24, 24], [-28, 30], [-70, 34], [-120, 30], [-160, 32]], 4);
	const cello: P[] = [[-174, 14], [-188, 2], [-196, 18], [-186, 34], [-172, 38]];
	const stars = [star5(-26, -38, 6.5, 0.2), star5(186, 34, 7, -0.3), star5(-50, 42, 5)];
	const sparks = [sparkle(30, -36, 9), sparkle(112, 42, 7), sparkle(-186, -36, 7)];
	const boy = face(96, 4, 12, false, 7620, to);
	const girl = face(128, 0, 12, true, 7640, to);
	const look = eye(172, 32, 13, 7660, to);
	const crease: P[] = [[-120, -52], [-104, 0], [-92, 52]];
	return {
		shadow: hatch(m([[-190, 52], [200, 52], [214, 66], [-176, 68]]), 0.02, 1.8, 7601, { cluster: 4, skip: 0.15, trim: 0.25 }),
		inside: shape(m(flap)) + shape(m(window)),
		flapInk: outline(m(flap), { w: 1.3, seed: 7602 }) + hatch(m(flap), 1.4, 2.2, 7603, { cluster: 3, skip: 0.3 }),
		red: wash(m(front), 7604, 0.4, 1.2),
		cream: shape(m(wave)),
		dots: halftone(m(wave), 7605, 5.4, 1.9, to([40, 40]), 150),
		wear: specks(m(front), 7606, 70, 1.6) + specks(m([[-200, -52], [-180, -52], [-184, -34], [-200, -30]]), 7607, 12, 2.2) + specks(m([[180, 34], [200, 30], [200, 52], [176, 52]]), 7608, 12, 2.2),
		creaseLight: stroke(m(crease), { w: 1.6, seed: 7609, over: 0 }),
		letters: brush('ONE WISH', { x: -186, y: -44, h: 31, seed: 7610, gap: 0.14, arch: 0.4, lean: 0.02, to }),
		shadowAt: [at(2.4), at(2.2)] as P,
		faces: boy.skin + girl.skin,
		faceInk: boy.ink + girl.ink,
		cheeks: boy.cheeks + girl.cheeks,
		marks: [...stars, ...sparks].map((s) => shape(m(s))).join(''),
		markInk: [...stars, ...sparks].map((s, i) => outline(m(s), { w: 0.8, seed: 7670 + i })).join('') + outline(m(heart(150, -22, 5)), { w: 0.8, seed: 7680 }),
		eyeWhite: look.white,
		eyeInk: look.ink + look.irisInk,
		iris: look.iris,
		groove: hatch(m(groove), 0.1, 1.6, 7681, { cluster: 3, skip: 0.1 }),
		windowTone: hatch(m(window), 0.75, 3.2, 7682, { cluster: 3, skip: 0.4, trim: 0.3 }),
		cello: [0, 1, 2].map((k) => stroke(m([[-150 + k * 46, 40], [-126 + k * 46, 12]]), { w: 0.9, seed: 7690 + k, over: 0.2 })).join(''),
		ink:
			outline(m(front), { w: 1.8, heavy: 1.3, seed: 7683 }) +
			line(m(wave.slice(0, 25)), { w: 0.9, seed: 7684 }) +
			line(m(wave.slice(25)), { w: 0.9, seed: 7685 }) +
			outline(m(window), { w: 1.5, heavy: 1.2, seed: 7686 }) +
			outline(m(cello), { w: 0.7, seed: 7687 }) +
			line(m(groove), { w: 0.7, seed: 7688 }) +
			line(m(crease), { w: 0.5, seed: 7689 }),
	};
}

/** Wood grain along one plank: wavy runs broken into pieces, bending round the knots, as plain pen strokes. */
function grain(y0: number, y1: number, lines: number, knots: P[], seed: number): string {
	const rnd = seeded(seed);
	const out: string[] = [];
	const yAt = (px: number, base: number, phase: number, amp: number) => base + Math.sin(px / 90 + phase) * amp + knots.reduce((s, [kx, ky]) => s + Math.sign(base - ky) * 14 * Math.exp(-(((px - kx) / 46) ** 2) - (((base - ky) / 22) ** 2)), 0);
	for (let k = 0; k < lines; k++) {
		const base = y0 + ((y1 - y0) * (k + 0.5)) / lines + (rnd() - 0.5) * 4;
		const phase = rnd() * 6;
		const amp = 1 + rnd() * 2.5;
		for (let x = -10 - rnd() * 80; x < W + 10; ) {
			const len = 50 + rnd() * 190;
			if (rnd() > 0.28) {
				const pts = [0, 0.5, 1].map((f): P => [x + len * f, yAt(x + len * f, base, phase, amp)]);
				const c: P = [2 * pts[1]![0] - (pts[0]![0] + pts[2]![0]) / 2, 2 * pts[1]![1] - (pts[0]![1] + pts[2]![1]) / 2];
				out.push(`M${at(pts[0]![0])} ${at(pts[0]![1])}Q${at(c[0])} ${at(c[1])} ${at(pts[2]![0])} ${at(pts[2]![1])}`);
			}
			x += len + 8 + rnd() * 50;
		}
	}
	return compact(out.join(''));
}

function roomArt() {
	const table: P[] = [[-10, TABLE], [W + 10, TABLE], [W + 10, H + 10], [-10, H + 10]];
	const seams = [236, 330, 456, 610];
	const knots: P[] = [[600, 292], [880, 520], [120, 400]];
	const bands = [TABLE, ...seams, H + 10];
	return {
		table: shape(table),
		grain: bands.slice(1).map((y, i) => grain(bands[i]! + 3, y - 3, 3 + i, knots, 7720 + i * 40)).join(''),
		seams: compact(seams.map((y, i) => `M${at(-8)} ${at(y + 1)}Q${at(W / 2)} ${at(y - 2 + i)} ${at(W + 8)} ${at(y + 2)}`).join('')),
		seamShade: seams.map((y, i) => hatch([[-10, y], [W + 10, y], [W + 10, y + 5 + i], [-10, y + 5 + i]], 0.04, 1.6, 7716 + i, { cluster: 5, skip: 0.35, trim: 0.5 })).join(''),
		knots: knots.map(([x, y], i) => [1, 0.6, 0.28].map((k, j) => outline(ellipse(x, y, 26 * k, 7 * k, 18), { w: 0.7 + j * 0.15, seed: 7703 + i * 3 + j })).join('')).join(''),
		wall: hatch([[-10, TOP], [W + 10, TOP], [W + 10, TABLE], [-10, TABLE]], 1.52, 3.2, 7705, { cluster: 4, skip: 0.45, trim: 0.5 }),
		ink: line([[-6, TABLE], [W / 2, TABLE + 1.5], [W + 6, TABLE - 1]], { w: 2.2, heavy: 1.2, seed: 7710, over: 1 }),
	};
}

/** The grip as CSS percentages of the figure, for the control laid over the fists and stick. */
const spot = (x0: number, y0: number, x1: number, y1: number) => `left:${(x0 / W) * 100}%;top:${((y0 - TOP) / (H - TOP)) * 100}%;width:${((x1 - x0) / W) * 100}%;height:${((y1 - y0) / (H - TOP)) * 100}%`;

/** The whole figure, frozen into wish-hands.art.ts. */
export function drawing() {
	void seeded;
	return {
		top: at(TOP),
		width: at(W),
		height: at(H - TOP),
		room: roomArt(),
		mug: mugArt(),
		frog: frogArt(),
		packet: packetArt(),
		poses: stickPoses(),
		pieces: halvesArt(),
		grips: [fistArt(0), fistArt(1)],
		grip: spot(220, 280, 780, 470),
	};
}
