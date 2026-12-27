// Where did I park?, for the Elements page: level 3 of a car park seen from the aisle, eight kinds of car front-on, their hazard lights, the driver and her ticket.
import { PINK, YELLOW, arc, dab, dot, draw, loop, shade, sheet, write } from './kit.ts';
import type { P } from '../../components/figures/ink/ink.ts';
import { ellipse, roundRect } from '../../components/figures/ink/desk.ts';
import { BLUE, GREEN, RED, box, finish, onAccent } from './computed-chain-kit.ts';
import type { Sheet } from './kit.ts';

// A bay is 56 x 112 units. The wall meets the floor at y 58; a car's tyres stand on y 92; every third bay line has a pillar.
const BAY = 56;
const HIGH = 112;
const WALL = 58;
const GROUND = 92;
const CREAM = '#fbf6ea';
const GLASS = '#cfe2f1';
const AMBER = '#ffa53a';
const SILVER = '#d4d0c6';
const TAN = '#e6c48f';
const SKIN = '#a8714d';
const COAT = '#9cc3a0';

interface Make {
	/** Half the body's width, half the roof's, and the roof and waist heights above the tyres. */
	w: number;
	roof: number;
	top: number;
	belt: number;
	colour: string;
	rails?: boolean;
}

// Hatchback, saloon, van, 4x4, city car, people carrier, coupe, estate.
const MAKES: Make[] = [
	{ w: 20, roof: 14, top: 40, belt: 22, colour: YELLOW },
	{ w: 22, roof: 14, top: 34, belt: 19, colour: BLUE },
	{ w: 22, roof: 20, top: 52, belt: 27, colour: CREAM },
	{ w: 23, roof: 18, top: 46, belt: 25, colour: GREEN, rails: true },
	{ w: 17, roof: 12, top: 37, belt: 21, colour: PINK },
	{ w: 21, roof: 17, top: 45, belt: 24, colour: RED },
	{ w: 22, roof: 12, top: 30, belt: 17, colour: SILVER },
	{ w: 21, roof: 16, top: 41, belt: 22, colour: TAN, rails: true },
];

// One car, front-on, centred on cx with its tyres on GROUND.
function car(s: Sheet, m: Make, cx: number): string {
	const base = GROUND - 4;
	const top = GROUND - m.top;
	const belt = GROUND - m.belt;
	const body: P[] = [
		[cx - m.w, base], [cx - m.w - 1, belt + 4], [cx - m.w + 1, belt - 1],
		[cx - m.roof - 1, top + 3], [cx - m.roof + 3, top], [cx + m.roof - 3, top], [cx + m.roof + 1, top + 3],
		[cx + m.w - 1, belt - 1], [cx + m.w + 1, belt + 4], [cx + m.w, base],
	];
	const screen: P[] = [[cx - m.roof + 2, top + 3], [cx + m.roof - 2, top + 3], [cx + m.w - 4, belt - 2], [cx - m.w + 4, belt - 2]];
	const plate = box(cx - 8, base - 7, cx + 8, base - 3);
	const lamps = [-1, 1].map((side) => ellipse(cx + side * (m.w - 6), belt + 5, 4, 2.6, 12));
	dab(s, body, m.colour);
	dab(s, screen, GLASS);
	dab(s, plate, CREAM);
	for (const lamp of lamps) dab(s, lamp, CREAM);
	return onAccent(s, () => {
		for (const side of [-1, 1]) {
			const x = cx + side * (m.w - 6);
			loop(s, box(x - 3.5, base - 1, x + 3.5, GROUND + 1), 1.2);
			shade(s, box(x - 3, base, x + 3, GROUND), 0.2, 1.1);
			loop(s, [[cx + side * m.w, belt + 1], [cx + side * (m.w + 5), belt - 1], [cx + side * (m.w + 5), belt + 3], [cx + side * m.w, belt + 4]], 1);
			draw(s, [[cx + side * 2, belt - 3], [cx + side * (m.w - 6), belt - 5]], 0.8);
		}
		loop(s, body, 1.6);
		loop(s, screen, 1.1);
		for (const lamp of lamps) loop(s, lamp, 1);
		loop(s, roundRect(cx - 9, belt + 3, cx + 9, belt + 8, 2), 1);
		for (const x of [-5, 0, 5]) draw(s, [[cx + x, belt + 4], [cx + x, belt + 7]], 0.6);
		loop(s, plate, 0.9);
		for (const x of [-5, -1, 3]) draw(s, [[cx + x, base - 5], [cx + x + 2.4, base - 5]], 0.7);
		draw(s, [[cx - m.w + 1, base - 9], [cx + m.w - 1, base - 9]], 0.8);
		if (m.rails) draw(s, [[cx - m.roof + 2, top - 2], [cx + m.roof - 2, top - 2]], 1.2);
		draw(s, [[cx - m.roof + 6, top + 6], [cx - m.roof + 9, top + 10]], 0.6);
	});
}

// The eight cars side by side, one 56 x 112 frame each, standing where a bay puts them.
function cars(): string {
	const s = sheet(4101);
	let marks = '';
	MAKES.forEach((m, k) => {
		const cx = k * BAY + BAY / 2;
		shade(s, [[cx - m.w - 2, GROUND - 1], [cx + m.w + 2, GROUND - 1], [cx + m.w + 6, GROUND + 3], [cx - m.w - 6, GROUND + 3]], -0.9, 1.6);
		marks += car(s, m, cx);
	});
	return finish(s, `0 0 ${BAY * MAKES.length} ${HIGH}`, [], marks);
}

// The same frames with only the hazard lights lit: amber over each front corner, and a few rays.
function lights(): string {
	const s = sheet(4201);
	let marks = '';
	MAKES.forEach((m, k) => {
		const cx = k * BAY + BAY / 2;
		const belt = GROUND - m.belt;
		for (const side of [-1, 1]) {
			const x = cx + side * (m.w - 6);
			const glow = ellipse(x, belt + 5, 8.5, 6, 16);
			dab(s, glow, AMBER);
			marks += onAccent(s, () => loop(s, ellipse(x, belt + 5, 4, 2.6, 12), 1.1));
			for (const a of [140, 165, 190, 215]) {
				const r = (side < 0 ? a : 180 - a) * (Math.PI / 180);
				draw(s, [[x + Math.cos(r) * 10, belt + 5 + Math.sin(r) * 7], [x + Math.cos(r) * 16, belt + 5 + Math.sin(r) * 11]], 1.2);
			}
		}
	});
	return finish(s, `0 0 ${BAY * MAKES.length} ${HIGH}`, [], marks);
}

// Three bays of concrete: the beam and a strip light, the blue level-3 band, a pillar stencilled 3C, the painted bay lines.
function bays(): string {
	const s = sheet(4301);
	const width = BAY * 3;
	let marks = '';
	const paper: P[][] = [];
	draw(s, [[0, 6], [width, 6]], 1.4);
	draw(s, [[0, 2], [width, 2]], 0.6);
	loop(s, roundRect(56, 8, 98, 12, 2), 1);
	draw(s, [[60, 6], [60, 8]], 0.8);
	draw(s, [[94, 6], [94, 8]], 0.8);
	const band = box(0, 26, width, 34);
	dab(s, band, BLUE);
	marks += onAccent(s, () => {
		draw(s, [[0, 26], [width, 26]], 0.7);
		draw(s, [[0, 34], [width, 34]], 0.7);
	});
	for (const [x, y] of [[20, 18], [74, 44], [140, 16], [150, 48], [36, 50]] as P[]) draw(s, [[x, y], [x + 3, y + 0.5]], 0.5);
	draw(s, [[0, WALL], [width, WALL]], 1.5);
	shade(s, box(0, WALL, width, WALL + 3), -0.9, 1.6);
	for (const x of [1, BAY, BAY * 2]) {
		draw(s, [[x - 1, WALL + 4], [x - 1.4, HIGH]], 0.8);
		draw(s, [[x + 1, WALL + 4], [x + 1.4, HIGH]], 0.8);
	}

	// The pillar on the line between the second and third bays, with its band and stencil.
	const px = BAY * 2;
	const pillar = box(px - 5, 6, px + 5, GROUND - 14);
	const stripe = box(px - 5, 26, px + 5, 34);
	paper.push(pillar);
	dab(s, stripe, BLUE);
	loop(s, pillar, 1.4);
	shade(s, box(px + 2, 7, px + 5, GROUND - 15), -0.9, 1.5);
	marks += onAccent(s, () => loop(s, stripe, 0.9));
	draw(s, arc(px - 1.6, 13, 2, 2.2, 200, 430, 8), 1);
	draw(s, arc(px - 1.6, 17.4, 2, 2.2, 270, 520, 8), 1);
	draw(s, arc(px + 3, 15.2, 2, 4.3, 60, 300, 10), 1);
	return finish(s, `0 0 ${width} ${HIGH}`, paper, marks);
}

// The aisle in front of the bays, 240 x 130: concrete, the painted lane arrow and its dashes.
function aisle(): string {
	const s = sheet(4401);
	const width = 240;
	let marks = '';
	draw(s, [[0, 1], [width, 1.3]], 1.2);
	for (let x = 6; x < width; x += 26) {
		const dash = box(x, 8, x + 14, 11);
		dab(s, dash, YELLOW);
		marks += onAccent(s, () => loop(s, dash, 0.8));
	}
	const arrow: P[] = [[20, 110], [56, 110], [56, 104], [70, 114], [56, 124], [56, 118], [20, 118]];
	loop(s, arrow, 1.1);
	for (const [x, y] of [[90, 58], [210, 62], [120, 96], [228, 24], [160, 124]] as P[]) draw(s, [[x, y], [x + 4, y + 0.4]], 0.5);
	return finish(s, `0 0 ${width} 130`, [], marks);
}

// The driver, 70 x 100, front-on: her headscarf, long coat and glasses, her bag on one arm and the car key held up in the other hand.
function driver(): string {
	const s = sheet(4501);
	const cx = 30;
	const hy = 19;
	const ink: string[] = [];
	const coat: P[] = [[cx - 13, 37], [cx + 13, 37], [cx + 17, 86], [cx - 17, 86]];
	const scarf: P[] = [...arc(cx, hy + 1, 13, 14, 180, 360, 16), [cx + 13, hy + 8], [cx + 16, 36], [cx + 10, 42], [cx, 44], [cx - 10, 42], [cx - 16, 36], [cx - 13, hy + 8]];
	const face = ellipse(cx, hy + 2, 8.5, 10, 28);
	const bag = roundRect(4, 62, 18, 75, 2);
	const legs = [-1, 1].map((side): P[] => [[cx + side * 3, 86], [cx + side * 7, 86], [cx + side * 7, 95], [cx + side * 3, 95]]);
	dab(s, coat, COAT);
	dab(s, scarf, PINK);
	dab(s, face, SKIN);
	dab(s, bag, TAN);
	for (const leg of legs) dab(s, leg, SKIN);
	ink.push(onAccent(s, () => {
		loop(s, coat, 1.5);
		draw(s, [[cx, 44], [cx, 85]], 0.8);
		for (const y of [52, 62, 72]) dot(s, cx + 2.6, y, 0.9);
		shade(s, [[cx + 7, 44], [cx + 13, 38], [cx + 17, 85], [cx + 9, 85]], -0.9, 2.4);
		loop(s, scarf, 1.3);
		for (const [x, y] of [[cx - 9, hy - 7], [cx, hy - 11], [cx + 9, hy - 7], [cx - 6, 38], [cx + 6, 38]] as P[]) dot(s, x, y, 0.9);
		loop(s, face, 1.3);
		for (const side of [-1, 1]) {
			loop(s, ellipse(cx + side * 3.4, hy + 1, 2.3, 2, 12), 0.7);
			dot(s, cx + side * 3.4, hy + 1.2, 0.75);
			draw(s, [[cx + side * 7, hy + 6], [cx + side * 5.6, hy + 7.4]], 0.5);
		}
		draw(s, [[cx - 1.1, hy + 0.8], [cx + 1.1, hy + 0.8]], 0.5);
		draw(s, arc(cx, hy + 5.6, 3.4, 2.2, 20, 160, 8), 0.9);
		for (const side of [-1, 1]) draw(s, [[cx + side * 2.4, hy + 8.6], [cx + side * 3.6, hy + 7.6]], 0.5);
		loop(s, bag, 1.1);
		draw(s, [[7, 62], [cx - 12, 39]], 0.9);
		draw(s, [[15, 62], [cx - 10, 39]], 0.9);
		for (const leg of legs) loop(s, leg, 1);
	}));
	for (const side of [-1, 1]) {
		const shoe = ellipse(cx + side * 6, 96, 5, 2.4, 12);
		loop(s, shoe, 1.2);
		shade(s, shoe, 0.1, 1.2);
	}

	// The arms: one down to the bag's handle, one held out pointing the key at the cars.
	const sleeve = (points: P[]) => {
		const outline: P[] = [...points.map(([x, y]): P => [x - 2.6, y]), ...points.slice().reverse().map(([x, y]): P => [x + 2.6, y])];
		dab(s, outline, COAT);
		ink.push(onAccent(s, () => loop(s, outline, 1.1)));
	};
	sleeve([[cx - 14, 40], [cx - 17, 54], [cx - 18, 62]]);
	sleeve([[cx + 13, 41], [cx + 20, 47], [cx + 27, 49]]);
	const hand = (x: number, y: number) => {
		const palm = ellipse(x, y, 3, 3.3, 10);
		dab(s, palm, SKIN);
		ink.push(onAccent(s, () => loop(s, palm, 0.9)));
	};
	hand(cx - 18, 64);
	const fob = roundRect(cx + 29, 42, cx + 35, 51, 2);
	dab(s, fob, '#4a4640');
	ink.push(onAccent(s, () => {
		loop(s, fob, 1);
		dot(s, cx + 32, 45, 0.9);
		loop(s, ellipse(cx + 30, 53.6, 2.2, 2.2, 10), 0.8);
		draw(s, [[cx + 29, 55], [cx + 27, 59], [cx + 28, 61]], 0.9);
		for (const r of [6, 9]) draw(s, arc(cx + 32, 46, r, r, -60, 30, 6), 0.7);
	}));
	hand(cx + 30, 50);
	return finish(s, '0 0 70 100', [], ink.join(''));
}

// The ticket stub, 92 x 40: card with a notch at each end, the barcode and the paid stamp.
function ticket(): string {
	const s = sheet(4601);
	const card: P[] = [[3, 3], [89, 3], [89, 15], ...arc(89, 20, 4, 5, 270, 90, 6).reverse(), [89, 37], [3, 37], [3, 25], ...arc(3, 20, 4, 5, 90, -90, 6).reverse(), [3, 3]];
	dab(s, card, CREAM);
	const marks = onAccent(s, () => {
		loop(s, card, 1.3);
		for (let x = 70; x < 84; x += 1.8) draw(s, [[x, 9], [x, 31]], x % 3.6 < 1.8 ? 1 : 0.5);
		draw(s, [[66, 6], [66, 34]], 0.5);
	});
	return finish(s, '0 0 92 40', [], marks);
}

write('el-park-cars', cars());
write('el-park-lights', lights());
write('el-park-bays', bays());
write('el-park-aisle', aisle());
write('el-park-driver', driver());
write('el-park-ticket', ticket());
