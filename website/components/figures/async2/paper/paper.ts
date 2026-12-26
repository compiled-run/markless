// A print shed at night with its press and the reporter's notepad on a nail, and the reader's phone in the morning showing the paper's front page.
import { at, box, curve, ellipse, hatch, line, outline, shape, stroke, wash } from './pen.ts';
import type { P } from './pen.ts';
import { STORIES } from './model.ts';

export const W = 1120;
export const H = 700;
const FLOOR = 650;
const SCREEN = { x0: 738, y0: 62, x1: 1062, y1: 628 };
const PHOTO = { x: 764, y: 292, w: 272, h: 164 };

const place = (pts: P[], ox: number, oy: number, k: number): P[] => pts.map(([x, y]) => [ox + x * k, oy + y * k]);

function groundArt() {
	const floor: P[] = [[0, FLOOR], [W, FLOOR], [W, H], [0, H]];
	return {
		ink: line([[0, FLOOR], [W / 2, FLOOR + 1.5], [W, FLOOR - 1]], { w: 2.4, heavy: 1, seed: 5001, over: 1 }),
		hatch: hatch(floor, 2.7, 9, 5002, { cluster: 4, skip: 0.45, trim: 0.5 }),
	};
}

/** The print shed: a saw-tooth roof under a hatched night sky with a moon, and the front page proof pinned to its wall. */
function shedArt() {
	const roof: P[] = [[20, 190], [160, 120], [160, 190], [300, 120], [300, 190], [440, 120], [440, 190], [580, 120]];
	const wall: P[] = [[20, FLOOR], ...roof, [580, FLOOR]];
	const sky: P[] = [[20, 26], [580, 26], ...roof.slice().reverse()];
	const moon: P[] = [...curve([[118, 46], [90, 54], [80, 80], [92, 104], [120, 110], [140, 98]], 6), ...curve([[140, 98], [114, 96], [102, 76], [118, 46]], 6)];
	const stars = [[230, 60], [380, 92], [500, 50], [300, 40]].map(([x, y], i) => {
		const star: P[] = Array.from({ length: 8 }, (_, k) => {
			const a = (k / 8) * Math.PI * 2 - Math.PI / 2;
			const r = k % 2 ? 6 : 16;
			return [(x ?? 0) + Math.cos(a) * r, (y ?? 0) + Math.sin(a) * r];
		});
		return { fill: shape(star), ink: outline(star, { w: 1.1, seed: 5040 + i }) };
	});
	const proof = box(58, 232, 192, 402, 3);
	const proofRules = [
		stroke([[72, 250], [178, 251]], { w: 2.2, seed: 5060, over: 0.4 }),
		stroke([[70, 260], [180, 260]], { w: 0.9, seed: 5061, over: 0.4 }),
		stroke([[76, 274], [172, 273]], { w: 4.2, seed: 5062, over: 0.3 }),
		stroke([[86, 288], [162, 289]], { w: 4.2, seed: 5063, over: 0.3 }),
		...[372, 382, 392].flatMap((y, i) => [stroke([[70, y], [120, y + 0.5]], { w: 0.9, seed: 5064 + i, over: 0.3 }), stroke([[130, y], [180, y]], { w: 0.9, seed: 5068 + i, over: 0.3 })]),
	].join('');
	const sock = socksArt(70, 300, 0.4, 5100);
	return {
		wall: shape(wall),
		wallInk: outline(wall, { w: 2.4, heavy: 1.6, seed: 5010, centre: [300, 400] }) + roof.slice(1, -1).map((_, i) => (i % 2 === 0 ? stroke([roof[i + 1] as P, roof[i + 2] as P], { w: 1.2, seed: 5020 + i, over: 0.3 }) : '')).join(''),
		wallTone: hatch([[540, 200], [580, 160], [580, FLOOR], [540, FLOOR]], 1.4, 7, 5011, { cluster: 4, skip: 0.3 }),
		sky: hatch(sky, -0.6, 7, 5012, { cluster: 5, skip: 0.15, trim: 0.3 }) + hatch(sky, 0.9, 9, 5013, { cluster: 4, skip: 0.35, trim: 0.4 }),
		moon: shape(moon),
		moonInk: outline(moon, { w: 1.6, heavy: 1, seed: 5030, centre: [96, 80] }),
		stars: stars.map((s) => s.fill).join(''),
		starInk: stars.map((s) => s.ink).join(''),
		proof: shape(proof),
		proofInk: outline(proof, { w: 1.5, heavy: 1, seed: 5050 }) + proofRules + sock.ink + shape(ellipse(125, 238, 5, 5, 12)),
		proofTone: sock.tone + hatch([[188, 236], [194, 240], [194, 404], [62, 406], [188, 402]], 1.5, 3, 5052, { cluster: 3 }),
	};
}

/** The press: a paper roll on top feeding a web down between two rollers and out onto a stack of printed papers. */
function pressArt() {
	const plinth = box(200, 600, 470, FLOOR, 2);
	const frame: P[] = curve([[232, 602], [244, 420], [262, 392], [300, 382], [440, 382], [478, 392], [496, 420], [508, 602]], 5);
	const rollers: P[] = [[310, 482], [432, 482]];
	const roll = ellipse(370, 344, 38, 38, 36);
	const web: P[] = [[368, 382], [369, 430], [371, 534], [420, 578], [520, 610]];
	const stack = [0, 1, 2].map((k) => box(482 + k * 3, 640 - k * 9, 572 - k * 2, 648 - k * 9, 1));
	const roller = rollers.map(([x, y], i) => {
		const rim = ellipse(x, y, 54, 54, 48);
		const hub = ellipse(x, y, 13, 13, 18);
		const shade: P[] = curve([[x + 50, y - 20], [x + 38, y + 38], [x - 10, y + 53], [x + 10, y + 40], [x + 30, y + 12], [x + 50, y - 20]], 4);
		return {
			fill: shape(rim),
			ink: outline(rim, { w: 2, heavy: 1.5, seed: 5200 + i * 10, centre: [x, y] }) + outline(hub, { w: 1.4, seed: 5201 + i * 10 }) + outline(ellipse(x, y, 40, 40, 40), { w: 0.7, seed: 5202 + i * 10 }),
			tone: hatch(shade, 0.7, 3.4, 5203 + i * 10, { cluster: 4, skip: 0.15 }),
			hub: shape(hub),
		};
	});
	return {
		fill: shape(plinth) + shape(frame) + stack.map((s) => shape(s)).join(''),
		ink:
			outline(plinth, { w: 1.8, heavy: 1.4, seed: 5210 }) +
			outline(frame, { w: 2.2, heavy: 1.6, seed: 5211, centre: [370, 500] }) +
			stack.map((s, k) => outline(s, { w: 1.1, seed: 5212 + k })).join('') +
			line(web, { w: 1.3, seed: 5216 }) +
			line(web.map(([x, y]) => [x + 7, y - 2]), { w: 0.8, seed: 5217 }) +
			stroke([[338, 382], [350, 372]], { w: 1.6, seed: 5218, over: 0.3 }) +
			stroke([[402, 382], [390, 372]], { w: 1.6, seed: 5219, over: 0.3 }),
		tone: hatch([[470, 400], [496, 420], [508, 602], [470, 602]], 1.45, 3.2, 5230, { cluster: 4, skip: 0.2 }) + hatch(plinth, 0.3, 4, 5231, { cluster: 4, skip: 0.3 }),
		rollers: roller.map((r) => r.fill).join(''),
		rollerInk: roller.map((r) => r.ink).join(''),
		rollerTone: roller.map((r) => r.tone).join(''),
		hubs: roller.map((r) => r.hub).join(''),
		roll: shape(roll),
		rollInk: outline(roll, { w: 1.8, heavy: 1.2, seed: 5240 }) + outline(ellipse(370, 344, 24, 24, 28), { w: 0.8, seed: 5241 }) + outline(ellipse(370, 344, 8, 8, 14), { w: 1.2, seed: 5242 }),
		rollTone: hatch(ellipse(378, 352, 28, 28, 24), 1, 3, 5243, { cluster: 3, skip: 0.2 }),
		shadow: hatch(box(196, FLOOR + 2, 580, FLOOR + 16), 0.15, 3, 5250, { cluster: 4, skip: 0.3 }),
	};
}

function socksArt(ox: number, oy: number, k: number, seed: number) {
	const a = place(curve([[78, 18], [118, 18], [120, 92], [156, 116], [166, 138], [146, 152], [86, 136], [74, 110], [78, 18]], 4), ox, oy, k);
	const b = place(curve([[150, 28], [186, 22], [200, 96], [236, 118], [244, 140], [222, 154], [172, 124], [154, 40], [150, 28]], 4), ox, oy, k);
	const cuff = (pts: P[]) => place(pts, ox, oy, k);
	const w = Math.max(0.8, 1.6 * k * 1.6);
	return {
		fill: shape(a) + shape(b),
		ink:
			outline(a, { w, heavy: w * 0.7, seed }) +
			outline(b, { w, heavy: w * 0.7, seed: seed + 1 }) +
			[30, 42].map((y, i) => stroke(cuff([[78, y], [119, y]]), { w: w * 1.2, seed: seed + 2 + i, over: 0.2 })).join('') +
			[38, 50].map((y, i) => stroke(cuff([[154, y], [189, y - 4]]), { w: w * 1.2, seed: seed + 4 + i, over: 0.2 })).join(''),
		tone: hatch(cuff([[100, 60], [120, 60], [122, 94], [150, 116], [160, 136], [140, 146], [104, 120]]), 1.2, 6 * k, seed + 6, { cluster: 3, skip: 0.2 }),
	};
}

function toastArt(ox: number, oy: number, seed: number) {
	const top = place(curve([[46, 130], [40, 110], [58, 92], [88, 86], [110, 92], [134, 84], [168, 86], [204, 96], [230, 112], [236, 130], [46, 130]], 5), ox, oy, 1);
	const side = place([[46, 130], [236, 130], [234, 144], [48, 144]], ox, oy, 1);
	const butter = place(curve([[112, 98], [150, 96], [164, 108], [160, 116], [136, 118], [128, 126], [122, 118], [106, 116], [104, 104], [112, 98]], 4), ox, oy, 1);
	const pat = place(box(118, 94, 154, 108, 3), ox, oy, 1);
	const rays = [[-0.5, 30], [0, 26], [0.5, 30], [-1, 34], [1, 34]].map(([a, r], i) => {
		const cx = ox + 136;
		const cy = oy + 82;
		const d = a ?? 0;
		return stroke([[cx + Math.sin(d) * (r ?? 0) * 0.6, cy - Math.cos(d) * (r ?? 0) * 0.6], [cx + Math.sin(d) * (r ?? 0) * 1.6, cy - Math.cos(d) * (r ?? 0) * 1.6]], { w: 1.6, seed: seed + 10 + i, over: 0.3 });
	});
	return {
		fill: shape(top) + shape(side) + shape(butter) + shape(pat),
		ink: outline(top, { w: 1.8, heavy: 1, seed }) + outline(side, { w: 1.6, heavy: 1.4, seed: seed + 1 }) + outline(butter, { w: 1.4, seed: seed + 2 }) + outline(pat, { w: 1.2, seed: seed + 3 }) + line([[ox + 8, oy + 152], [ox + 264, oy + 151]], { w: 1.4, seed: seed + 4 }) + rays.join(''),
		tone: hatch(side, 0.1, 3, seed + 5, { cluster: 4, skip: 0.1 }) + hatch(place([[60, 112], [100, 100], [190, 104], [224, 124], [56, 126]], ox, oy, 1), 0.6, 9, seed + 6, { cluster: 3, skip: 0.4, trim: 0.5 }),
	};
}

function pigeonArt(ox: number, oy: number, seed: number) {
	const p = (pts: P[]) => place(pts, ox, oy, 1);
	const body = p(curve([[80, 92], [110, 70], [160, 66], [196, 84], [204, 112], [180, 134], [130, 138], [92, 122], [60, 112], [80, 92]], 5));
	const head = p(ellipse(192, 54, 22, 22, 28));
	const beak = p([[211, 50], [232, 58], [211, 64]]);
	const chain = Array.from({ length: 7 }, (_, i) => {
		const t = i / 6;
		const [x, y] = [ox + 172 + t * 30, oy + 74 + Math.sin(t * Math.PI) * 18];
		return outline(ellipse(x, y, 4, 3, 10), { w: 1, seed: seed + 20 + i });
	}).join('');
	const medal = p(ellipse(188, 96, 9, 9, 16));
	const crown = p(box(178, 4, 206, 34, 2));
	const brim = p(ellipse(192, 34, 22, 4, 18));
	const legs = [[128, 136], [154, 136]].map(([x, y], i) => stroke(p([[x ?? 0, y ?? 0], [(x ?? 0) - 2, 156], [(x ?? 0) - 12, 160]]), { w: 1.6, seed: seed + 30 + i, over: 0.3 }) + stroke(p([[(x ?? 0) - 2, 156], [(x ?? 0) + 8, 160]]), { w: 1.4, seed: seed + 32 + i, over: 0.3 }));
	return {
		fill: shape(body) + shape(head) + shape(beak) + shape(medal) + shape(crown) + shape(brim),
		ink:
			outline(crown, { w: 1.4, heavy: 1, seed: seed + 8 }) +
			outline(brim, { w: 1.4, seed: seed + 9 }) +
			outline(body, { w: 1.8, heavy: 1.2, seed }) +
			outline(head, { w: 1.6, heavy: 1, seed: seed + 1 }) +
			outline(beak, { w: 1.2, seed: seed + 2 }) +
			shape(p(ellipse(198, 50, 3, 3.4, 10))) +
			line(p(curve([[104, 88], [140, 84], [170, 100], [150, 116], [112, 108]], 4)), { w: 1.2, seed: seed + 3 }) +
			chain +
			outline(medal, { w: 1.2, seed: seed + 4 }) +
			legs.join('') +
			line([[ox + 8, oy + 161], [ox + 264, oy + 160]], { w: 1.4, seed: seed + 5 }),
		tone: hatch(p([[110, 112], [180, 120], [200, 112], [180, 134], [130, 138], [92, 122]]), 0.4, 3, seed + 6, { cluster: 3, skip: 0.15 }) + hatch(p(ellipse(184, 62, 12, 12, 14)), 1.1, 3, seed + 7, { cluster: 3 }) + hatch(crown, 0.5, 2.4, seed + 10, { cluster: 4 }) + hatch(crown, 2.1, 2.8, seed + 11, { cluster: 4 }),
	};
}

function kettleArt(ox: number, oy: number, seed: number) {
	const p = (pts: P[]) => place(pts, ox, oy, 1);
	const body = p(curve([[96, 150], [84, 104], [100, 70], [180, 70], [196, 104], [186, 150], [96, 150]], 5));
	const lid = p(ellipse(140, 66, 38, 7, 24));
	const knob = p(ellipse(140, 56, 10, 6, 14));
	const handle = p(curve([[104, 72], [112, 30], [140, 22], [168, 30], [176, 72]], 6));
	const spout = p([[190, 116], [222, 82], [236, 74], [238, 82], [200, 128]]);
	const steam = [[244, 64], [256, 50]].map(([x, y], i) => stroke(p(curve([[x ?? 0, y ?? 0], [(x ?? 0) - 8, (y ?? 0) - 14], [(x ?? 0) + 6, (y ?? 0) - 28], [(x ?? 0) - 4, (y ?? 0) - 42]], 5)), { w: 1.4, seed: seed + 10 + i, over: 0.4 }));
	return {
		fill: shape(body) + shape(spout) + shape(lid) + shape(knob),
		ink: outline(body, { w: 1.9, heavy: 1.4, seed, centre: [ox + 140, oy + 110] }) + outline(spout, { w: 1.4, seed: seed + 1 }) + outline(lid, { w: 1.2, seed: seed + 2 }) + outline(knob, { w: 1.2, seed: seed + 3 }) + line(handle, { w: 2.2, heavy: 1, seed: seed + 4 }) + steam.join('') + line([[ox + 8, oy + 152], [ox + 264, oy + 151]], { w: 1.4, seed: seed + 5 }),
		tone: hatch(p([[160, 76], [180, 72], [196, 104], [186, 148], [164, 148]]), 1.3, 3, seed + 6, { cluster: 3, skip: 0.1 }),
	};
}

/** One photo per headline, all drawn into the same frame on the screen. */
function photosArt() {
	const { x, y } = PHOTO;
	const socks = socksArt(x, y, 1, 5300);
	return [socks, toastArt(x, y, 5320), pigeonArt(x, y, 5360), kettleArt(x - 22, y + 4, 5400)];
}

/** The phone, front-on and standing on its edge, with a little depth on its right side. */
function phoneArt() {
	const body = box(720, 40, 1080, FLOOR, 46, 6);
	const depth: P[] = [[1080, 90], [1092, 98], [1092, FLOOR - 8], [1076, FLOOR - 1]];
	const screen = box(SCREEN.x0, SCREEN.y0, SCREEN.x1, SCREEN.y1, 30, 6);
	const notch = box(872, 70, 928, 82, 6);
	const button = box(1082, 200, 1090, 260, 3);
	return {
		body: shape(body) + shape(button),
		ink: outline(body, { w: 2.6, heavy: 1.8, seed: 5500, centre: [900, 345] }) + outline(screen, { w: 1.4, seed: 5501 }) + outline(button, { w: 1.2, seed: 5502 }) + line(depth, { w: 1.6, heavy: 0.8, seed: 5503 }),
		depth: hatch(depth, 1.5, 3, 5504, { cluster: 4, skip: 0.1 }),
		screen: shape(screen),
		notch: shape(notch),
		shadow: hatch(box(704, FLOOR + 2, 1100, FLOOR + 18), 0.12, 3, 5505, { cluster: 4, skip: 0.25 }),
		sun: sunArt(),
	};
}

function sunArt() {
	const disc = ellipse(648, 108, 30, 30, 32);
	const rays = Array.from({ length: 9 }, (_, i) => {
		const a = (i / 9) * Math.PI * 2 + 0.2;
		return stroke([[648 + Math.cos(a) * 40, 108 + Math.sin(a) * 40], [648 + Math.cos(a) * 56, 108 + Math.sin(a) * 56]], { w: 1.6, seed: 5520 + i, over: 0.3 });
	});
	return { fill: shape(disc), ink: outline(disc, { w: 1.6, heavy: 0.8, seed: 5519 }) + rays.join('') };
}

/** What scrolls on the screen: the masthead rules, the headline's wash, the photo frame and the body text. */
function feedArt() {
	const head = box(758, 194, 1042, 280, 6);
	const frame = box(PHOTO.x, PHOTO.y, PHOTO.x + PHOTO.w, PHOTO.y + PHOTO.h, 2);
	const body = [474, 491, 508, 525, 542, 559, 576].flatMap((y, i) => [
		shape([[766, y], [828, y + 0.6 - (i % 3) * 0.4], [890 - (i === 6 ? 50 : 0), y + 0.5]], false),
		shape([[910, y], [972, y - 0.5 + (i % 2) * 0.6], [1034 - (i === 3 ? 60 : 0), y]], false),
	]);
	const mark = ellipse(900, 114, 13, 13, 20);
	return {
		wash: wash(head, 5640, 3, 5),
		rules: stroke([[758, 174], [1042, 175]], { w: 2.6, seed: 5641, over: 0.4 }) + stroke([[758, 182], [1042, 182]], { w: 1, seed: 5642, over: 0.4 }),
		frame: shape(frame),
		frameInk: outline(frame, { w: 1.4, seed: 5643 }),
		body: body.join(''),
		mark: shape(mark),
		markInk: outline(mark, { w: 1.2, seed: 5644 }) + stroke([[893, 111], [900, 118], [907, 111]], { w: 1.8, seed: 5645, over: 0.2 }),
	};
}

/** The pull spinner: a ring with a gap and an arrow head, drawn about its own centre. */
function spinnerArt() {
	const ring = Array.from({ length: 26 }, (_, i): P => {
		const a = -Math.PI / 2 + (i / 25) * Math.PI * 1.55;
		return [Math.cos(a) * 18, Math.sin(a) * 18];
	});
	return line(ring, { w: 2.6, heavy: 0.6, seed: 5700 }) + shape([[-24, 2], [-12, 2], [-18, -9]]);
}

/** The reporter's notepad, drawn about its own centre: spiral rings, ruled lines, a scribble and a pencil. */
function notepadArt() {
	const page = box(-62, -74, 62, 76, 4);
	const back: P[] = [[-58, -70], [66, -70], [66, 80], [-58, 80]];
	const rings = Array.from({ length: 7 }, (_, i) => outline(ellipse(-45 + i * 15, -76, 4, 7, 12), { w: 1.1, seed: 5810 + i }));
	const ruled = [-6, 14, 34, 54].map((y) => shape([[-52, y], [52, y + 0.4]], false)).join('');
	const scribble = stroke(curve([[-46, 28], [-36, 22], [-28, 30], [-18, 22], [-8, 30], [4, 22], [14, 28]], 4), { w: 1.2, seed: 5820, over: 0.3 }) + stroke(curve([[-46, 48], [-34, 42], [-22, 50], [-10, 42], [0, 48]], 4), { w: 1.2, seed: 5821, over: 0.3 });
	const pencil: P[] = [[30, 70], [74, -6], [84, 0], [40, 76]];
	const tip: P[] = [[30, 70], [40, 76], [28, 86]];
	return {
		back: shape(back),
		page: shape(page),
		ink: outline(page, { w: 1.8, heavy: 1.2, seed: 5800 }) + line([[66, -66], [66, 80], [-56, 80]], { w: 1.3, seed: 5801 }) + rings.join('') + scribble,
		ruled,
		pencil: shape(pencil),
		pencilInk: outline(pencil, { w: 1.2, seed: 5830 }) + outline(tip, { w: 1, seed: 5831 }) + shape(place([[28, 86], [31, 80], [34, 82]], 0, 0, 1)),
		tag: [at(0), at(-28)] as const,
	};
}

/** The nail and string the notepad hangs from in the shed, left behind when it goes. */
function nailArt() {
	return stroke([[506, 212], [506, 226]], { w: 2, seed: 5900, over: 0.2 }) + line(curve([[506, 222], [486, 236], [470, 236]], 5), { w: 0.9, seed: 5901 }) + line(curve([[506, 222], [526, 236], [544, 236]], 5), { w: 0.9, seed: 5902 });
}

const spot = ([x, y]: P, turn: number) => `transform: translate(${at(x)}px, ${at(y)}px) rotate(${turn}deg)`;

/** The whole figure, frozen into paper.art.ts. */
export function drawing() {
	const photos = photosArt();
	return {
		width: at(W),
		height: at(H),
		ground: groundArt(),
		shed: shedArt(),
		press: pressArt(),
		phone: phoneArt(),
		feed: feedArt(),
		photos: photos.map((photo, i) => ({ id: STORIES[i]?.photo ?? String(i), fill: photo.fill, ink: photo.ink, tone: photo.tone })),
		screen: { x: at(SCREEN.x0), y: at(SCREEN.y0), w: at(SCREEN.x1 - SCREEN.x0), h: at(SCREEN.y1 - SCREEN.y0) },
		text: { x: at(900), masthead: at(162), top: at(229), bottom: at(266) },
		spinner: { ink: spinnerArt(), at: spot([900, 112], 0) },
		notepad: notepadArt(),
		nail: nailArt(),
		route: shape(curve([[560, 600], [620, 560], [660, 470], [720, 420]], 6), false),
		slip: { press: spot([506, 300], -3), phone: spot([724, 540], 7) },
		stories: STORIES.length,
	};
}
