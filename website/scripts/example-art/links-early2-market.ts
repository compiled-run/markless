// The night market: a street of five food stalls under string lights (400 x 250, the counters' tops at y 178), their lanterns, signs and the mystery bowl's chalkboard; then each stall's counter close up, its dish, its cook, steam, and the order ticket.
import { PINK, YELLOW, arc, dab, dot, draw, guy, loop, shade, sheet, write } from './kit.ts';
import type { P } from '../../components/figures/ink/ink.ts';
import { ellipse, roundRect } from '../../components/figures/ink/desk.ts';
import { BLUE, GREEN, RED, box, finish, onAccent } from './computed-chain-kit.ts';
import type { Sheet } from './kit.ts';

const WOOD = '#d9b38c';
const GLOW = '#ffe7a3';
const ORANGE = '#f4a259';
const STALL_W = 76;
const LEFT = 10;
const AWNINGS = [RED, GREEN, PINK, YELLOW, BLUE];
const COUNTER = 178;
const STREET = 214;

const stars = (s: Sheet, at: P[]) => {
	for (const [x, y] of at) {
		draw(s, [[x - 2.2, y], [x + 2.2, y]], 0.7);
		draw(s, [[x, y - 2.2], [x, y + 2.2]], 0.7);
	}
};

// The striped awning of one stall, its posts and its counter; `marks` collects dark ink on pastel.
function stall(s: Sheet, i: number, marks: string[]) {
	const x0 = LEFT + i * STALL_W + 3;
	const x1 = x0 + STALL_W - 6;
	const top = 78;
	const roof: P[] = [[x0 - 2, top + 14], [x0 + 6, top], [x1 - 6, top], [x1 + 2, top + 14]];
	const stripes: P[][] = [];
	for (let k = 0; k < 4; k++) {
		const a = x0 - 2 + ((x1 - x0 + 4) * k * 2) / 8;
		const b = x0 - 2 + ((x1 - x0 + 4) * (k * 2 + 1)) / 8;
		stripes.push([[a, top + 14], [a + 4, top + 1], [b + 4, top + 1], [b, top + 14]]);
	}
	dab(s, roof, '#f6efe2');
	for (const stripe of stripes) dab(s, stripe, AWNINGS[i]!);
	const scallops: P[] = [];
	for (let x = x0 - 2; x < x1 + 2; x += 9) scallops.push(...arc(x + 4.5, top + 14, 4.5, 4, 180, 0, 6).reverse());
	const valance: P[] = [[x0 - 2, top + 14], ...scallops, [x1 + 2, top + 14]];
	dab(s, valance, AWNINGS[i]!);
	marks.push(
		onAccent(s, () => {
			loop(s, roof, 1.6);
			draw(s, valance, 1.2);
			for (const stripe of stripes) draw(s, [stripe[0]!, stripe[1]!], 0.8);
		}),
	);
	// Posts down to the street.
	for (const x of [x0 + 2, x1 - 2]) draw(s, [[x, top + 16], [x, STREET + 4]], 1.6);
	// The counter: a wooden top and a planked front.
	const counterTop = box(x0 - 3, COUNTER, x1 + 3, COUNTER + 6);
	const front = box(x0, COUNTER + 6, x1, STREET + 2);
	dab(s, counterTop, WOOD);
	dab(s, front, '#c99a6e');
	marks.push(
		onAccent(s, () => {
			loop(s, counterTop, 1.5);
			loop(s, front, 1.4);
			for (let x = x0 + 11; x < x1; x += 11) draw(s, [[x, COUNTER + 7], [x + 0.4, STREET + 1]], 0.7);
			shade(s, box(x0 + 1, COUNTER + 7, x1 - 1, STREET + 1), -0.9, 3);
		}),
	);
	goods[i]!(s, (x0 + x1) / 2, marks);
}

const steamOver = (s: Sheet, cx: number, base: number) => {
	for (const dx of [-5, 3]) draw(s, Array.from({ length: 7 }, (_, k): P => [cx + dx + Math.sin(k * 1.1) * 2, base - k * 3.2]), 0.8);
};

// What each stall shows on its counter, centred on `cx`, standing on the counter top.
const goods: ((s: Sheet, cx: number, marks: string[]) => void)[] = [
	// Dumplings: two bamboo steamers stacked, lid on.
	(s, cx, marks) => {
		const lower = box(cx - 18, COUNTER - 12, cx + 18, COUNTER);
		const upper = box(cx - 17, COUNTER - 23, cx + 17, COUNTER - 12);
		const lid: P[] = [[cx - 17, COUNTER - 23], ...arc(cx, COUNTER - 23, 17, 7, 180, 360, 12), [cx + 17, COUNTER - 23]];
		for (const shape of [lower, upper, lid]) dab(s, shape, '#e8cf9a');
		marks.push(
			onAccent(s, () => {
				for (const shape of [lower, upper, lid]) loop(s, shape, 1.3);
				for (const y of [COUNTER - 6, COUNTER - 17]) draw(s, [[cx - 16, y], [cx + 16, y]], 0.6);
				dot(s, cx, COUNTER - 30, 1.4);
			}),
		);
		steamOver(s, cx, COUNTER - 34);
	},
	// Skewers on a charcoal grill.
	(s, cx, marks) => {
		const grill = box(cx - 22, COUNTER - 9, cx + 22, COUNTER);
		dab(s, grill, '#9d958c');
		const coals = [ellipse(cx - 10, COUNTER - 9, 4, 1.6, 8), ellipse(cx + 6, COUNTER - 9, 4, 1.6, 8)];
		for (const coal of coals) dab(s, coal, ORANGE);
		marks.push(onAccent(s, () => loop(s, grill, 1.4)));
		for (let k = 0; k < 4; k++) {
			const x = cx - 15 + k * 10;
			draw(s, [[x - 3, COUNTER - 10], [x + 5, COUNTER - 32]], 0.9);
			for (let m = 0; m < 3; m++) {
				const chunk = ellipse(x + 0.6 + m * 1.9, COUNTER - 15 - m * 5, 2.8, 2.4, 8);
				dab(s, chunk, m === 1 ? GREEN : '#c0714f');
				marks.push(onAccent(s, () => loop(s, chunk, 0.9)));
			}
		}
		for (const dx of [-8, 8]) draw(s, Array.from({ length: 6 }, (_, k): P => [cx + dx + Math.sin(k) * 2.5, COUNTER - 36 - k * 3]), 0.8);
	},
	// Bubble tea: three cups with domed lids and straws.
	(s, cx, marks) => {
		for (const dx of [-16, 0, 16]) {
			const cup: P[] = [[cx + dx - 6, COUNTER - 20], [cx + dx + 6, COUNTER - 20], [cx + dx + 4.5, COUNTER], [cx + dx - 4.5, COUNTER]];
			const tea: P[] = [[cx + dx - 5.6, COUNTER - 15], [cx + dx + 5.6, COUNTER - 15], [cx + dx + 4.5, COUNTER], [cx + dx - 4.5, COUNTER]];
			dab(s, tea, dx === 0 ? PINK : '#d8b48a');
			marks.push(
				onAccent(s, () => {
					loop(s, cup, 1.2);
					draw(s, arc(cx + dx, COUNTER - 20, 6, 4, 180, 360, 8), 1);
					for (const [px, py] of [[-2, -3], [1.5, -4], [0, -1.5], [-3, -6]] as P[]) dot(s, cx + dx + px, COUNTER + py, 0.9);
				}),
			);
			draw(s, [[cx + dx + 1, COUNTER - 23], [cx + dx + 3, COUNTER - 32]], 1.2);
		}
	},
	// Mango sticky rice: a crate of mangoes and a plate.
	(s, cx, marks) => {
		const crate = box(cx - 22, COUNTER - 10, cx, COUNTER);
		dab(s, crate, WOOD);
		const mangoes = [ellipse(cx - 17, COUNTER - 12, 5, 3.6, 12), ellipse(cx - 9, COUNTER - 13, 5, 3.6, 12), ellipse(cx - 13, COUNTER - 17, 5, 3.6, 12)];
		for (const mango of mangoes) dab(s, mango, '#ffc94a');
		const plate = ellipse(cx + 12, COUNTER - 2, 11, 2.6, 16);
		const rice: P[] = [[cx + 4, COUNTER - 3], ...arc(cx + 10, COUNTER - 3, 6, 6, 180, 360, 8), [cx + 16, COUNTER - 3]];
		const slice: P[] = [[cx + 13, COUNTER - 4], [cx + 17, COUNTER - 10], [cx + 22, COUNTER - 8], [cx + 21, COUNTER - 4]];
		dab(s, slice, '#ffc94a');
		marks.push(
			onAccent(s, () => {
				loop(s, crate, 1.3);
				for (const mango of mangoes) loop(s, mango, 1);
				loop(s, slice, 0.9);
			}),
		);
		loop(s, plate, 1.2);
		loop(s, rice, 1);
	},
	// The mystery bowl: a big pot with its lid on, and a ladle.
	(s, cx, marks) => {
		const pot: P[] = [[cx - 18, COUNTER - 22], [cx + 18, COUNTER - 22], [cx + 15, COUNTER], [cx - 15, COUNTER]];
		const lid: P[] = [[cx - 19, COUNTER - 22], ...arc(cx, COUNTER - 22, 19, 6, 180, 360, 12), [cx + 19, COUNTER - 22]];
		dab(s, pot, '#8c8578');
		marks.push(
			onAccent(s, () => {
				loop(s, pot, 1.5);
				shade(s, [[cx + 6, COUNTER - 21], [cx + 17, COUNTER - 21], [cx + 14, COUNTER - 1], [cx + 5, COUNTER - 1]], -0.9, 1.8);
			}),
		);
		loop(s, lid, 1.4);
		dot(s, cx, COUNTER - 29, 1.8);
		draw(s, [[cx + 22, COUNTER - 2], [cx + 26, COUNTER - 30]], 1.2);
		loop(s, ellipse(cx + 22, COUNTER - 2, 3, 1.6, 8), 1);
	},
];

function street(): string {
	const s = sheet(51001);
	const marks: string[] = [];
	// The moon, stars and the rooftops behind.
	const moon: P[] = [...arc(362, 22, 11, 11, 60, 300, 14), ...arc(367, 20, 8.5, 10, 255, 115, 10)];
	dab(s, moon, YELLOW);
	marks.push(onAccent(s, () => loop(s, moon, 1.2)));
	stars(s, [[30, 14], [120, 8], [214, 16], [300, 10], [70, 34], [258, 38], [390, 46]]);
	const roofs: P[] = [[0, 96], [0, 62], [24, 62], [24, 50], [60, 50], [70, 40], [80, 50], [120, 50], [120, 58], [176, 58], [176, 44], [214, 44], [230, 32], [246, 44], [292, 44], [292, 56], [340, 56], [340, 48], [400, 48], [400, 96]];
	loop(s, roofs, 1.2);
	shade(s, roofs, 0.75, 5.5);
	for (const [x, y] of [[40, 66], [96, 62], [196, 58], [312, 64], [370, 60]] as P[]) {
		const window = box(x, y, x + 8, y + 9);
		dab(s, window, GLOW);
		marks.push(onAccent(s, () => loop(s, window, 0.9)));
	}
	// String lights swagging across, bulbs lit.
	const swag = (x0: number, x1: number, y: number, sag: number): P[] => Array.from({ length: 13 }, (_, k) => [x0 + ((x1 - x0) * k) / 12, y + Math.sin((Math.PI * k) / 12) * sag] as P);
	for (const [x0, x1] of [[-4, 134], [134, 266], [266, 404]] as const) {
		const wire = swag(x0, x1, 30, 12);
		draw(s, wire, 0.9);
		for (let k = 1; k < 12; k += 2) {
			const [bx, by] = wire[k]!;
			const bulb = ellipse(bx, by + 3.5, 2, 2.6, 8);
			dab(s, bulb, YELLOW);
			marks.push(onAccent(s, () => loop(s, bulb, 0.7)));
		}
	}
	for (let i = 0; i < 5; i++) stall(s, i, marks);
	// The street: cobbles.
	draw(s, [[0, STREET + 4], [400, STREET + 4.5]], 1.6);
	for (let row = 0; row < 3; row++)
		for (let x = (row % 2) * 9 - 4; x < 404; x += 18) loop(s, ellipse(x + 9, STREET + 12 + row * 12, 7.5, 4, 10), 0.7);
	shade(s, box(0, STREET + 6, 400, 250), -0.9, 4.5);
	return finish(s, '0 0 400 250', [], marks.join(''));
}

// A paper lantern, two 26 x 36 frames: unlit, then lit with a glow round it.
function lantern(): string {
	const s = sheet(52001);
	const marks: string[] = [];
	for (const [cell, lit] of [[0, false], [26, true]] as const) {
		const cx = cell + 13;
		const body = ellipse(cx, 20, 8.5, 10, 22);
		if (lit) {
			dab(s, ellipse(cx, 20, 12, 13.5, 22), GLOW);
			dab(s, body, ORANGE);
			dab(s, ellipse(cx, 20, 4.5, 6, 14), YELLOW);
		}
		const draw_ = () => {
			loop(s, body, 1.3);
			draw(s, arc(cx, 20, 4.5, 10, 270, 450, 10), 0.6);
			draw(s, arc(cx, 20, 4.5, 10, 90, 270, 10), 0.6);
			draw(s, [[cx, 10.5], [cx, 29.5]], 0.6);
			draw(s, [[cx - 4, 10.5], [cx + 4, 10.5], [cx + 4, 8], [cx - 4, 8], [cx - 4, 10.5]], 1);
			draw(s, [[cx - 4, 29.5], [cx + 4, 29.5], [cx + 4, 32], [cx - 4, 32], [cx - 4, 29.5]], 1);
			draw(s, [[cx, 32], [cx - 1, 35.5]], 0.7);
			draw(s, [[cx + 1, 32], [cx + 2, 35.5]], 0.7);
		};
		if (lit) marks.push(onAccent(s, draw_));
		else draw_();
		draw(s, [[cx, 0], [cx, 8]], 0.8);
	}
	return finish(s, '0 0 52 36', [ellipse(13, 20, 8.5, 10, 22)], marks.join(''));
}

// A wooden sign, 64 x 36, hung on two cords.
function sign(): string {
	const s = sheet(53001);
	const board = roundRect(2, 7, 62, 34, 3);
	dab(s, board, WOOD);
	const marks = onAccent(s, () => {
		loop(s, board, 1.5);
		shade(s, box(4, 31, 61, 34), -0.9, 1.4);
		for (const x of [10, 54]) dot(s, x, 10.5, 0.8);
	});
	for (const x of [10, 54]) draw(s, [[x, 0], [x, 10]], 0.8);
	return finish(s, '0 0 64 36', [], marks);
}

// A chalkboard on an A-frame, 72 x 56, standing on the street.
function chalkboard(): string {
	const s = sheet(54001);
	const board = roundRect(4, 4, 68, 40, 2);
	const slate = '#3a3833';
	dab(s, board, slate);
	const marks = onAccent(s, () => {
		loop(s, board, 1.8);
		loop(s, roundRect(7, 7, 65, 37, 1.5), 0.8);
	});
	for (const [a, b] of [[[10, 40], [6, 56]], [[62, 40], [66, 56]]] as [P, P][]) draw(s, [a, b], 1.6);
	draw(s, [[14, 47], [58, 47]], 0.9);
	return finish(s, '0 0 72 56', [], marks);
}

// The close-up counter on a dish page, 400 x 250: the stall's back wall, its awning edge, a lit lantern and the counter top at y 190.
function counter(): string {
	const s = sheet(55001);
	const marks: string[] = [];
	const valance: P[] = [[0, 0], [400, 0], [400, 14]];
	for (let x = 400; x > 0; x -= 20) valance.push(...arc(x - 10, 14, 10, 8, 0, 180, 6));
	valance.push([0, 14]);
	dab(s, valance, RED);
	marks.push(
		onAccent(s, () => {
			loop(s, valance, 1.6);
			for (let x = 20; x < 400; x += 40) draw(s, [[x, 0], [x, 12]], 0.7);
		}),
	);
	// The back wall: planks, a shelf of jars and a hanging menu board.
	for (let x = 30; x < 400; x += 44) draw(s, [[x, 26], [x + 0.6, 190]], 0.6);
	draw(s, [[262, 70], [376, 70]], 1.4);
	for (const [x, h, colour] of [[270, 16, YELLOW], [290, 20, RED], [310, 14, GREEN], [332, 18, PINK], [352, 15, ORANGE]] as const) {
		const jar = roundRect(x, 70 - h, x + 12, 70, 2);
		dab(s, jar, colour);
		marks.push(onAccent(s, () => loop(s, jar, 1)));
	}
	// The counter top and front.
	const top = box(-4, 190, 404, 200);
	dab(s, top, WOOD);
	marks.push(
		onAccent(s, () => {
			loop(s, top, 1.7);
			for (const x of [60, 170, 300]) draw(s, [[x, 193], [x + 30, 193.5]], 0.6);
		}),
	);
	const front = box(-4, 200, 404, 254);
	dab(s, front, '#c99a6e');
	marks.push(
		onAccent(s, () => {
			for (let x = 24; x < 400; x += 26) draw(s, [[x, 201], [x + 0.5, 250]], 0.8);
			shade(s, front, -0.9, 3.4);
		}),
	);
	return finish(s, '0 0 400 250', [], marks.join(''));
}

// Each dish, 140 x 100, standing on y 96.
function dish(kind: string): string {
	const s = sheet(56001 + kind.length * 13);
	const marks: string[] = [];
	const accent = (shape: P[], colour: string, w = 1.3, details = () => {}) => {
		dab(s, shape, colour);
		marks.push(
			onAccent(s, () => {
				loop(s, shape, w);
				details();
			}),
		);
	};
	const DOUGH = '#fbf6ea';
	if (kind === 'dumplings') {
		const basket = box(26, 66, 114, 96);
		accent(basket, '#e8cf9a', 1.6);
		marks.push(onAccent(s, () => { for (const y of [74, 88]) draw(s, [[28, y], [112, y]], 0.7); }));
		for (const [x, y] of [[44, 60], [70, 58], [96, 60], [57, 50], [83, 50]] as P[]) {
			const dumpling: P[] = [[x - 12, y + 6], ...arc(x, y + 6, 12, 11, 180, 360, 12), [x + 12, y + 6]];
			accent(dumpling, DOUGH, 1.3, () => {
				for (const dx of [-5, -1.5, 2, 5.5]) draw(s, [[x + dx, y - 3], [x + dx * 0.6, y + 2]], 0.7);
			});
		}
	}
	if (kind === 'skewers') {
		accent(ellipse(70, 86, 60, 11, 28), DOUGH, 1.5);
		for (const [y, shift] of [[84, 0], [74, 8], [64, -4]] as P[]) {
			draw(s, [[14 + shift, y + 1], [126 + shift, y - 1]], 1.1);
			for (let m = 0; m < 4; m++) {
				const cx = 40 + shift + m * 18;
				const cy = y - (m - 1.5) * 0.5;
				accent(roundRect(cx - 7, cy - 6, cx + 7, cy + 6, 3.5), m === 1 ? GREEN : m === 2 ? RED : '#c0714f', 1.1);
			}
		}
	}
	if (kind === 'bubble-tea') {
		const cup: P[] = [[50, 34], [90, 34], [85, 96], [55, 96]];
		dab(s, cup, '#f1eee8');
		const tea: P[] = [[51.3, 48], [88.7, 48], [85, 96], [55, 96]];
		dab(s, tea, PINK);
		marks.push(onAccent(s, () => { for (let k = 0; k < 12; k++) dot(s, 60 + ((k * 23) % 22), 78 + ((k * 7) % 15), 2.8); }));
		marks.push(
			onAccent(s, () => {
				loop(s, cup, 1.6);
				draw(s, arc(70, 34, 20, 7, 180, 360, 14), 1.3);
			}),
		);
		draw(s, [[73, 28], [82, 12]], 2.4);
		const sleeve = box(52.4, 58, 87.6, 68);
		accent(sleeve, YELLOW, 1);
	}
	if (kind === 'mango-sticky-rice') {
		accent(ellipse(70, 88, 60, 10, 28), '#cfe3f0', 1.5);
		const rice: P[] = [[24, 86], ...arc(48, 86, 24, 26, 180, 360, 14), [72, 86]];
		accent(rice, DOUGH, 1.3, () => {
			for (const [x, y] of [[40, 72], [52, 68], [46, 80], [58, 78], [36, 82]] as P[]) draw(s, [[x, y], [x + 2, y - 1]], 0.8);
		});
		for (let k = 0; k < 4; k++) {
			const x = 74 + k * 10;
			accent([[x, 86], [x + 4, 62 + k * 2], [x + 12, 60 + k * 2], [x + 10, 86]], '#ffc94a', 1.1);
		}
		accent(ellipse(48, 58, 10, 3, 12), '#f6efe2', 0.9);
	}
	if (kind === 'mystery-bowl') {
		const bowl: P[] = [[16, 50], [124, 50], [112, 82], [92, 94], [48, 94], [28, 82]];
		accent(bowl, BLUE, 1.7);
		marks.push(onAccent(s, () => draw(s, [[30, 66], [110, 66]], 0.8)));
		accent(ellipse(70, 50, 54, 9, 28), ORANGE, 1.3, () => {
			for (let k = 0; k < 5; k++) draw(s, [[34 + k * 6, 52], [40 + k * 7, 44], [48 + k * 6, 53]], 0.8);
		});
		for (const [x, y] of [[44, 48], [86, 50], [64, 46]] as P[]) accent(ellipse(x, y, 8, 4, 12), DOUGH, 1);
		accent(ellipse(98, 46, 7, 5, 12), GREEN, 1);
		draw(s, [[104, 52], [128, 6]], 1.6);
		draw(s, [[110, 52], [133, 8]], 1.6);
	}
	return finish(s, '0 0 140 100', [], marks.join(''));
}

function steam(): string {
	const s = sheet(57001);
	for (const [x, lean] of [[10, 1], [22, -1], [34, 1]] as P[]) draw(s, Array.from({ length: 12 }, (_, k): P => [x + Math.sin(k * 0.8) * 3.4 * lean, 58 - k * 4.6]), 1.1);
	return finish(s, '0 0 44 60', []);
}

// The order ticket, 120 x 54: a paper slip pinned to the counter.
function ticket(): string {
	const s = sheet(58001);
	const slip: P[] = [[4, 4], [116, 3], [117, 50], [96, 52], [74, 49], [52, 52], [30, 49], [4, 51]];
	dab(s, slip, '#fbf6ea');
	const marks = onAccent(s, () => {
		loop(s, slip, 1.3);
	});
	dab(s, ellipse(60, 4, 3.2, 3.2, 10), RED);
	return finish(s, '0 0 120 56', [], marks);
}

write('links-early2-market-street', street());
write('links-early2-market-lantern', lantern());
write('links-early2-market-sign', sign());
write('links-early2-market-chalk', chalkboard());
write('links-early2-market-counter', counter());
for (const kind of ['dumplings', 'skewers', 'bubble-tea', 'mango-sticky-rice', 'mystery-bowl']) write(`links-early2-market-${kind}`, dish(kind));
write('links-early2-market-steam', steam());
write('links-early2-market-ticket', ticket());
const cooks = [
	guy({ seed: 59001, hair: 'curly', eyes: 'lids', mouth: 'smile', top: 'tee', bust: true, accent: [RED, 'chest'] }),
	guy({ seed: 59011, hair: 'flat', eyes: 'dots', mouth: 'grin', top: 'crew', bust: true, accent: [GREEN, 'chest'] }),
	guy({ seed: 59021, hair: 'long', eyes: 'wide', mouth: 'smile', top: 'tee', bust: true, accent: [PINK, 'chest'] }),
	guy({ seed: 59031, hair: 'quiff', eyes: 'dots', mouth: 'smirk', top: 'crew', bust: true, accent: [YELLOW, 'chest'] }),
	guy({ seed: 59041, hair: 'bald', eyes: 'lids', mouth: 'flat', beard: 'full', top: 'tee', bust: true, wrinkles: true, accent: [BLUE, 'chest'] }),
];
cooks.forEach((drawing, i) => write(`links-early2-market-cook-${i + 1}`, drawing));
