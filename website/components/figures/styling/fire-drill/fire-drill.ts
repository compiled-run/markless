// An office block drawn front-on as a cutaway: the landlord's top and ground floors, one floor let to a tenant, a fire alarm on the ground floor and the landlord's roller in its tray.
import { arc, at, box, curve, ellipse, hatch, line, outline, shape, stroke, wash } from './pen.ts';
import type { P } from './pen.ts';

export const W = 680;
export const H = 460;
const GROUND = 420;
const X0 = 40;
const X1 = 380;
const MID = (X0 + X1) / 2;
const ROOF = 88;
const SLAB = [196, 308];
const FLOORS = [
	{ top: ROOF, bottom: SLAB[0] ?? 0 },
	{ top: SLAB[0] ?? 0, bottom: SLAB[1] ?? 0 },
	{ top: SLAB[1] ?? 0, bottom: GROUND },
];
const DOORS = [X0 + 30, X1 - 30 - 56];
const WELLS: P[] = [
	[558, 372],
	[622, 372],
];

const txt = ([x, y]: P) => ({ x: at(x), y: at(y) });

function ground() {
	const strip = box(0, GROUND, W, H);
	return {
		hatch: hatch(strip, 2.6, 7, 4101, { cluster: 5, skip: 0.45, trim: 0.55 }),
		ink: line([[0, GROUND], [W, GROUND + 1]], { w: 2.6, heavy: 1, seed: 4102, over: 2 }),
		kerb: shape([[0, GROUND + 18], [W / 2, GROUND + 18.6], [W, GROUND + 17]], false),
	};
}

/** A file tab standing up from its sheet, open along the bottom where it joins. */
/** Two loose clouds over the street, so the block stands in a day. */
function sky() {
	const cloud = (cx: number, cy: number, k: number, seed: number) => {
		const puffs = [
			...arc(cx - 26 * k, cy, 14 * k, 13 * k, Math.PI * 0.95, Math.PI * 1.75, 6),
			...arc(cx, cy - 8 * k, 20 * k, 18 * k, Math.PI * 1.15, Math.PI * 1.9, 8),
			...arc(cx + 27 * k, cy - 1 * k, 14 * k, 13 * k, Math.PI * 1.3, Math.PI * 2.05, 6),
		];
		return line(puffs, { w: 1.3, seed, over: 1 }) + stroke([[cx - 42 * k, cy + 2 * k], [cx + 42 * k, cy + 2 * k]], { w: 1, seed: seed + 1, over: 1 });
	};
	return cloud(520, 70, 1, 4090) + cloud(620, 120, 0.7, 4092);
}

function tab(x0: number, y0: number, x1: number, y1: number, seed: number) {
	const r = 7;
	const body: P[] = [[x0, y1], ...arc(x0 + r, y0 + r, r, r, Math.PI, Math.PI * 1.5, 5), ...arc(x1 - r, y0 + r, r, r, Math.PI * 1.5, Math.PI * 2, 5), [x1, y1]];
	return { paper: shape(body), ink: line(body, { w: 1.8, heavy: 1, seed, over: 1 }) };
}

/** A file tab sticking out sideways from its sheet, open along the left where it joins. */
function flag(x0: number, y0: number, x1: number, y1: number, seed: number) {
	const r = 7;
	const body: P[] = [[x0, y0], ...arc(x1 - r, y0 + r, r, r, Math.PI * 1.5, Math.PI * 2, 5), ...arc(x1 - r, y1 - r, r, r, 0, Math.PI / 2, 5), [x0, y1]];
	return { paper: shape(body), ink: line(body, { w: 1.8, heavy: 1, seed, over: 1 }) };
}

function building() {
	const shell = box(X0, ROOF, X1, GROUND);
	const parapet = box(X0 - 8, ROOF - 18, X1 + 8, ROOF);
	const slabs = SLAB.map((y) => box(X0, y - 5, X1, y + 5));
	const pane = box(MID - 34, ROOF + 26, MID + 34, ROOF + 80, 2);
	const sky = box(MID - 30, ROOF + 30, MID + 30, ROOF + 76);
	const shade: P[] = [[X1 - 26, ROOF + 6], [X1 - 2, ROOF + 6], [X1 - 2, GROUND - 2], [X1 - 26, GROUND - 2]];
	return {
		tab: tab(X0, 30, X0 + 196, ROOF - 18, 4110),
		tabText: txt([X0 + 14, ROOF - 30]),
		paper: shape(shell) + shape(parapet),
		tone:
			hatch(parapet, 0.5, 4.4, 4111, { cluster: 4, skip: 0.2, trim: 0.3 }) +
			hatch(shade, 1.35, 6, 4112, { cluster: 4, skip: 0.35, trim: 0.5 }) +
			slabs.map((s, i) => hatch(s, 0.4, 3.2, 4113 + i, { cluster: 5, skip: 0.15, trim: 0.2 })).join('') +
			hatch(sky, 0.9, 7, 4116, { cluster: 3, skip: 0.5, trim: 0.6 }),
		ink:
			outline(shell, { w: 2.8, heavy: 1.6, seed: 4120 }) +
			outline(parapet, { w: 2, heavy: 1.2, seed: 4121 }) +
			slabs.map((s, i) => line([s[0] as P, s[1] as P], { w: 1.4, seed: 4122 + i, over: 1 }) + line([s[3] as P, s[2] as P], { w: 2, heavy: 1, seed: 4124 + i, over: 1 })).join('') +
			outline(pane, { w: 1.6, heavy: 1, seed: 4126 }) +
			stroke([[MID, ROOF + 27], [MID, ROOF + 79]], { w: 1.2, seed: 4127, over: 0.5 }) +
			stroke([[MID - 33, ROOF + 53], [MID + 33, ROOF + 53]], { w: 1.2, seed: 4128, over: 0.5 }),
		pencil:
			FLOORS.map(({ bottom }) => shape([[X0 - 40, bottom - 92], [X1 + 40, bottom - 92]], false)).join('') +
			shape([[MID, ROOF - 30], [MID, GROUND + 20]], false) +
			shape([[X0 - 30, ROOF], [X1 + 30, ROOF]], false),
	};
}

function door(x: number, bottom: number, seed: number) {
	const leaf = box(x, bottom - 89, x + 56, bottom - 6, 2);
	const frame = box(x - 5, bottom - 94, x + 61, bottom - 5, 2);
	const glass = box(x + 13, bottom - 79, x + 43, bottom - 57, 2);
	return {
		fill: shape(leaf),
		ink:
			outline(frame, { w: 1.4, heavy: 1, seed }) +
			outline(leaf, { w: 1.9, heavy: 1.2, seed: seed + 1 }) +
			outline(glass, { w: 1.1, seed: seed + 2 }) +
			outline(ellipse(x + 46, bottom - 44, 3.4, 3.4, 12), { w: 1.2, seed: seed + 3 }) +
			stroke([[x + 10, bottom - 18], [x + 46, bottom - 18]], { w: 0.9, seed: seed + 4, over: 0.4 }),
		tone: hatch([[x + 40, bottom - 87], [x + 54, bottom - 87], [x + 54, bottom - 8], [x + 40, bottom - 8]], 1.2, 3.4, seed + 5, { cluster: 3, skip: 0.2, trim: 0.3 }),
	};
}

function floorDoors(floors: number[]) {
	const all = floors.flatMap((f, i) => DOORS.map((x, k) => door(x, FLOORS[f]?.bottom ?? 0, 4200 + i * 40 + k * 10)));
	return { fill: all.map((d) => d.fill).join(''), ink: all.map((d) => d.ink).join(''), tone: all.map((d) => d.tone).join('') };
}

function tenant() {
	const { top, bottom } = FLOORS[1] ?? { top: 0, bottom: 0 };
	const sheet = box(X0 + 8, top + 8, X1 - 8, bottom - 5, 3);
	const stripes = Array.from({ length: 16 }, (_, k) => X0 + 24 + k * 19.5)
		.filter((x) => x < X1 - 18)
		.map((x) => shape([[x, top + 14], [x + 0.6, bottom - 12]], false))
		.join('');
	const pot: P[] = [[MID - 15, bottom - 34], [MID + 15, bottom - 34], [MID + 11, bottom - 6], [MID - 11, bottom - 6]].map(([x, y]): P => [x, y - 1]);
	const leaf = (dx: number, h: number, seed: number) => {
		const tip: P = [MID + dx, bottom - 34 - h];
		const blade = [...curve([[MID, bottom - 34], [MID + dx * 0.4 - 5, bottom - 34 - h * 0.6], tip], 6), ...curve([tip, [MID + dx * 0.4 + 5, bottom - 34 - h * 0.5], [MID, bottom - 34]], 6)];
		return { fill: shape(blade), ink: outline(blade, { w: 1.1, seed }) };
	};
	const leaves = [leaf(-26, 30, 4320), leaf(-9, 46, 4321), leaf(10, 42, 4322), leaf(27, 26, 4323)];
	return {
		paper: shape(sheet),
		ink: outline(sheet, { w: 1.8, heavy: 1, seed: 4310 }) + outline(pot, { w: 1.4, heavy: 1, seed: 4311 }) + leaves.map((l) => l.ink).join(''),
		stripes,
		plant: leaves.map((l) => l.fill).join(''),
		pot: shape(pot),
		potTone: hatch(pot, 1.1, 2.8, 4312, { cluster: 3, skip: 0.2 }),
		doors: floorDoors([1]),
		tab: flag(X1 - 12, top + 18, X1 + 156, top + 52, 4330),
		tabText: txt([X1 + 2, top + 44]),
	};
}

function beacon(top: number, seed: number) {
	const base = box(MID - 18, top + 5, MID + 18, top + 10, 1.5);
	const dome: P[] = [[MID - 13, top + 10], ...arc(MID, top + 10, 13, 13, 0, Math.PI, 14).reverse(), [MID + 13, top + 10]];
	const rays = [-2.4, -1.9, -1.25, -0.6, 0.6, 1.25, 1.9, 2.4].map((a, i) => {
		const dir = a + Math.PI / 2;
		const c: P = [MID, top + 14];
		return stroke([[c[0] + Math.cos(dir) * 19, c[1] + Math.sin(dir) * 19], [c[0] + Math.cos(dir) * 29, c[1] + Math.sin(dir) * 29]], { w: 1.5, seed: seed + 10 + i, over: 0.3 });
	});
	return {
		fill: shape(dome),
		ink: outline(base, { w: 1.2, seed }) + outline(dome, { w: 1.4, heavy: 1, seed: seed + 1 }),
		rays: rays.join(''),
	};
}

function alarmLight() {
	const all = FLOORS.map(({ top }, i) => beacon(top, 4400 + i * 30));
	const room = (top: number, bottom: number): P[] => box(X0 + 6, top + 8, X1 - 6, bottom - 8);
	return {
		fill: all.map((b) => b.fill).join(''),
		ink: all.map((b) => b.ink).join(''),
		rays: all.map((b) => b.rays).join(''),
		flood: FLOORS.map(({ top, bottom }, i) => wash(room(top, bottom), 4500 + i, 1, 2.5)).join(''),
		glow: FLOORS.map(({ top, bottom }, i) => hatch(room(top, bottom), -0.5, 9, 4510 + i, { cluster: 4, skip: 0.4, trim: 0.5 })).join(''),
	};
}

function pullStation() {
	const { bottom } = FLOORS[2] ?? { bottom: 0 };
	const body = box(MID - 46, bottom - 84, MID + 46, bottom - 8, 7);
	const slot = box(MID - 29, bottom - 51, MID + 29, bottom - 37, 4);
	const bar = box(MID - 28, bottom - 50, MID + 28, bottom - 38, 4);
	return {
		hit: shape(box(MID - 56, bottom - 94, MID + 56, bottom + 2, 8)),
		body: shape(body),
		ink: outline(body, { w: 2, heavy: 1.4, seed: 4601 }) + outline(slot, { w: 1.2, seed: 4602 }),
		slot: shape(slot),
		bar: shape(bar),
		barInk: outline(bar, { w: 1.5, heavy: 1, seed: 4603 }),
		pull: at(14),
		text: txt([MID, bottom - 60]),
	};
}

/** A rounded bar from a to b, r thick each side. */
function capsule(a: P, b: P, r: number): P[] {
	const ang = Math.atan2(b[1] - a[1], b[0] - a[0]);
	return [...arc(b[0], b[1], r, r, ang - Math.PI / 2, ang + Math.PI / 2, 6), ...arc(a[0], a[1], r, r, ang + Math.PI / 2, ang + Math.PI * 1.5, 6)];
}

function roller() {
	const tray: P[] = [[526, 378], [656, 378], [650, GROUND], [532, GROUND]];
	const wells = WELLS.map(([x, y]) => box(x - 28, y + 4, x + 28, y + 12, 3));
	const sleeve = box(-28, -13, 28, 13, 9);
	const wire: P[] = [[28, 0], [37, 0], [37, -24], [6, -33]];
	const grip = capsule([6, -33], [-30, -112], 5.5);
	return {
		tray: shape(tray),
		trayInk: outline(tray, { w: 2, heavy: 1.4, seed: 4701 }) + stroke([[590, 378], [590, 390]], { w: 1.2, seed: 4702, over: 0.3 }),
		trayTone: hatch([[624, 392], [653, 392], [650, GROUND], [624, GROUND]], 1.25, 3.4, 4703, { cluster: 4, skip: 0.3 }),
		wellA: shape(wells[0] ?? []),
		wellB: shape(wells[1] ?? []),
		text: txt([591, 410]),
		hit: shape(box(-52, -124, 48, 20, 8)),
		sleeve: shape(sleeve),
		sleeveInk: outline(sleeve, { w: 1.9, heavy: 1.3, seed: 4710 }) + [-14, 0, 14].map((x, i) => stroke([[x, -11], [x + 2, 11]], { w: 0.7, seed: 4711 + i, over: 0.2 })).join(''),
		frame: stroke(wire, { w: 2.2, seed: 4720, over: 0.3 }),
		grip: shape(grip),
		gripInk: outline(grip, { w: 1.6, heavy: 1, seed: 4721 }),
		gripTone: hatch(grip, 0.25, 2.4, 4722, { cluster: 3, skip: 0.2 }),
		wells: WELLS.map(([x, y]) => at(x) + 'px ' + at(y) + 'px'),
	};
}

/** The whole figure, frozen into fire-drill.art.ts. */
export function drawing() {
	return {
		width: at(W),
		height: at(H),
		sky: sky(),
		ground: ground(),
		building: building(),
		landlord: floorDoors([0, 2]),
		tenant: tenant(),
		light: alarmLight(),
		alarm: pullStation(),
		roller: roller(),
	};
}
