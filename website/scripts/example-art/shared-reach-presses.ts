// Stop the presses, for the Shared page: a newsroom at night across from a news kiosk, a café and a bench, every overlay drawn on the street's own 240 x 362 grid.
import { PINK, YELLOW, arc, dab, dot, draw, loop, shade, sheet, write } from './kit.ts';
import type { Sheet } from './kit.ts';
import { pathOf } from '../../components/figures/ink/ink.ts';
import type { P } from '../../components/figures/ink/ink.ts';
import { ellipse, roundRect } from '../../components/figures/ink/desk.ts';
import { BLUE, GREEN, box, finish, onAccent } from './computed-chain-kit.ts';

const VIEW = '0 0 240 362';
const CREAM = '#fbf6ea';
const GREY = '#d9d5cc';
const WOOD = '#d9a86c';
const LIGHT_SKIN = '#ecc7a2';
const DARK_SKIN = '#9a6442';

// An opaque fill, for paper that must hide what is behind it.
const solid = (s: Sheet, poly: P[], colour: string) => void (s.wash += `<path fill="${colour}" d="${pathOf(poly, true)}"/>`);

// The newsroom fills y 0 to 136, the kiosk and café y 138 to 250, the pavement ends at y 352.
const DESK = 132;
const SHOPS = 138;
const FLOOR = 352;

function street(): string {
	const s = sheet(7101);
	const marks: string[] = [];

	// The newsroom window, its hanging lamp and the clock at ten to midnight.
	loop(s, box(3, 3, 237, DESK + 2), 1.8);
	draw(s, [[3, DESK - 4], [237, DESK - 4]], 1);
	const glow = ellipse(30, 36, 20, 12, 24);
	dab(s, glow, YELLOW);
	draw(s, [[30, 3], [30, 20]], 0.9);
	loop(s, [[21, 30], [39, 30], [35, 20], [25, 20]], 1.3);
	loop(s, ellipse(74, 26, 10, 10, 24), 1.2);
	draw(s, [[74, 26], [74, 18.5]], 1.1);
	draw(s, [[74, 26], [69.5, 23.5]], 1);
	for (let h = 0; h < 12; h++) {
		const a = (h / 12) * Math.PI * 2;
		dot(s, 74 + Math.sin(a) * 7.8, 26 - Math.cos(a) * 7.8, 0.5);
	}

	// The press behind glass: its frame, the paper running between the rollers and out.
	loop(s, box(170, 8, 234, 56), 1.4);
	for (const x of [176, 200, 226]) draw(s, [[x, 10], [x - 6, 54]], 0.5);
	loop(s, [[178, 50], [228, 50], [230, 54], [176, 54]], 1.1);
	for (const x of [180, 224]) draw(s, [[x, 50], [x, 20]], 1.2);
	draw(s, [[172, 24], [232, 24]], 0.9);
	draw(s, [[172, 44], [232, 44]], 0.9);
	shade(s, box(171, 9, 178, 55), -0.9, 3);

	// The kiosk: a striped awning, its counter and the bundles of papers under tonight's.
	const awning: P[] = [[4, SHOPS + 4], [116, SHOPS + 4], [118, SHOPS + 18], [2, SHOPS + 18]];
	for (let i = 0; i < 8; i++) if (i % 2 === 0) dab(s, box(4 + i * 14, SHOPS + 5, 18 + i * 14, SHOPS + 17), PINK);
	loop(s, awning, 1.5);
	for (let i = 1; i < 8; i++) draw(s, [[4 + i * 14, SHOPS + 5], [3 + i * 14, SHOPS + 17]], 0.7);
	draw(s, [[8, SHOPS + 18], [8, 248]], 1.4);
	draw(s, [[112, SHOPS + 18], [112, 248]], 1.4);
	loop(s, box(4, 236, 116, 250), 1.5);
	shade(s, box(6, 238, 114, 248), -0.9, 3.4);
	for (const [y, lean] of [[226, 1], [231, -1]] as const) loop(s, [[12 + lean, y], [106 + lean, y], [107, y + 5], [11, y + 5]], 0.9);
	draw(s, [[30, 236], [30, 226]], 0.6);
	draw(s, [[90, 236], [90, 226]], 0.6);

	// The café: a scalloped awning over a window with a ledge and a cup on it.
	const scallop: P[] = [[124, SHOPS + 4], [236, SHOPS + 4], [236, SHOPS + 14]];
	for (let x = 236; x > 124; x -= 14) scallop.push(...arc(x - 7, SHOPS + 14, 7, 5, 0, 180, 6));
	dab(s, scallop, GREEN);
	marks.push(onAccent(s, () => {
		loop(s, scallop, 1.4);
		for (let x = 138; x < 236; x += 14) draw(s, [[x, SHOPS + 5], [x, SHOPS + 14]], 0.6);
	}));
	loop(s, box(126, SHOPS + 22, 234, 248), 1.6);
	loop(s, box(124, 244, 236, 250), 1.2);
	for (const [x, y] of [[130, 174], [134, 170], [222, 236], [226, 232]] as P[]) draw(s, [[x, y], [x + 8, y - 8]], 0.6);
	const cup: P[] = [[212, 234], [224, 234], [222, 244], [214, 244]];
	dab(s, cup, CREAM);
	marks.push(onAccent(s, () => {
		loop(s, cup, 1);
		draw(s, arc(225, 238, 3, 3, -80, 80, 6), 0.9);
	}));
	draw(s, [[216, 230], [217, 226], [215, 222]], 0.6);
	draw(s, [[220, 230], [221, 226], [219, 222]], 0.6);

	// The pavement, the lamp post and the bench Olu sits on.
	draw(s, [[0, FLOOR], [240, FLOOR - 0.5]], 1.6);
	shade(s, box(0, FLOOR + 1, 240, 361), -0.6, 4);
	const lamp = ellipse(20, 262, 15, 13, 22);
	dab(s, lamp, YELLOW);
	loop(s, [[14, 256], [26, 256], [28, 268], [12, 268]], 1.3);
	draw(s, [[11, 256], [20, 250], [29, 256]], 1.2);
	draw(s, [[18, 268], [17, FLOOR]], 1.6);
	draw(s, [[22, 268], [23, FLOOR]], 1.6);
	loop(s, box(14, FLOOR - 8, 26, FLOOR), 1.2);
	for (const y of [290, 298]) loop(s, box(44, y, 196, y + 5), 1);
	loop(s, box(40, 326, 200, 333), 1.4);
	for (const x of [48, 192]) draw(s, [[x, 333], [x, FLOOR]], 1.6);
	shade(s, box(42, 328, 198, 332), -0.9, 3);

	return finish(s, VIEW, [], marks.join(''));
}

// A head front-on with eyes, nose and mouth, on its own skin.
function face(s: Sheet, cx: number, cy: number, rx: number, ry: number, skin: string, look: 'down' | 'up') {
	const head = ellipse(cx, cy, rx, ry, 30);
	dab(s, head, skin);
	return onAccent(s, () => {
		loop(s, head, 1.3);
		const ey = look === 'down' ? cy + 1 : cy - 1;
		for (const side of [-1, 1]) {
			const x = cx + side * rx * 0.4;
			if (look === 'down') draw(s, arc(x, ey - 0.5, 2.4, 1.6, 20, 160, 6), 0.9);
			else {
				loop(s, ellipse(x, ey, 2.2, 2.6, 12), 0.7);
				dot(s, x, ey + 0.4, 0.9);
				draw(s, [[x - side * 3, ey - 6 - (side > 0 ? 1.5 : 0)], [x + side * 2, ey - 5]], 0.8);
			}
		}
		draw(s, [[cx - 0.5, ey + 2], [cx - 2, ey + 5.5], [cx + 1, ey + 6]], 0.8);
		if (look === 'down') draw(s, arc(cx, ey + 7, 3.5, 2, 20, 160, 6), 0.9);
		else loop(s, ellipse(cx, ey + 9.5, 1.8, 2.2, 10), 0.8);
		for (const side of [-1, 1]) loop(s, arc(cx + side * (rx + 1), cy + 1, 2.4, 3.4, side < 0 ? 90 : -90, side < 0 ? 270 : 90, 8), 0.8);
	});
}

// Mrs Nakamura at the typewriter: grey bob, glasses, sleeves rolled to the elbow, hands on the keys.
function editor(): string {
	const s = sheet(7201);
	const marks: string[] = [];
	const cx = 120;

	const blouse: P[] = [[cx - 30, 70], [cx - 12, 58], [cx + 12, 58], [cx + 30, 70], [cx + 34, 108], [cx - 34, 108]];
	dab(s, blouse, BLUE);
	marks.push(onAccent(s, () => {
		loop(s, blouse, 1.3);
		draw(s, [[cx - 7, 58], [cx, 66], [cx + 7, 58]], 0.9);
	}));
	const neck = box(cx - 5, 50, cx + 5, 60);
	dab(s, neck, LIGHT_SKIN);
	marks.push(onAccent(s, () => loop(s, neck, 0.9)));
	const bob: P[] = [...arc(cx, 36, 17, 19, 175, 365, 18), [cx + 18, 50], [cx + 11, 50], [cx + 13, 34], [cx - 13, 34], [cx - 11, 50], [cx - 18, 50]];
	dab(s, bob, GREY);
	marks.push(face(s, cx, 38, 12, 14, LIGHT_SKIN, 'down'));
	marks.push(onAccent(s, () => {
		loop(s, bob, 1.3);
		for (const x of [-8, -2, 5, 11]) draw(s, [[cx + x, 22], [cx + x - 3, 30]], 0.6);
		for (const side of [-1, 1]) loop(s, ellipse(cx + side * 4.8, 38.6, 4, 3.4, 14), 0.8);
		draw(s, [[cx - 1, 38.2], [cx + 1, 38.2]], 0.7);
	}));

	// Upper arms down the sides, the rolled cuff, then the forearms to the keys.
	for (const side of [-1, 1]) {
		const upper: P[] = [[cx + side * 28, 70], [cx + side * 40, 96], [cx + side * 32, 100], [cx + side * 22, 76]];
		dab(s, upper, BLUE);
		const cuff: P[] = [[cx + side * 41, 95], [cx + side * 31, 101], [cx + side * 29, 96], [cx + side * 39, 90]];
		dab(s, cuff, BLUE);
		const arm: P[] = [[cx + side * 40, 98], [cx + side * 22, 114], [cx + side * 16, 110], [cx + side * 32, 100]];
		dab(s, arm, LIGHT_SKIN);
		const hand = ellipse(cx + side * 17, 114, 6, 4, 14);
		dab(s, hand, LIGHT_SKIN);
		marks.push(onAccent(s, () => {
			loop(s, upper, 1.1);
			loop(s, cuff, 1);
			loop(s, arm, 1);
			loop(s, hand, 1);
			draw(s, [[cx + side * 13, 114], [cx + side * 12, 117]], 0.6);
		}));
	}

	// The typewriter's body and keys; the sheet and platen are their own layer, over her arms.
	const body: P[] = [[34, 100], [206, 100], [222, DESK - 6], [18, DESK - 6]];
	dab(s, body, PINK);
	marks.push(onAccent(s, () => {
		loop(s, body, 1.5);
		for (const [row, y] of [[0, 108], [1, 115], [2, 122]] as const)
			for (let i = 0; i < 9 - row; i++) {
				const kx = cx - (8 - row) * 9 + i * 18 + row * 9;
				if (Math.abs(kx - cx + 17) < 7 || Math.abs(kx - cx - 17) < 7) continue;
				loop(s, ellipse(kx, y, 3.6, 2.6, 12), 0.8);
			}
		shade(s, [[170, 102], [206, 102], [220, DESK - 8], [180, DESK - 8]], -0.9, 3);
	}));
	return finish(s, VIEW, [], marks.join(''));
}

// The sheet rising out of the platen, with the platen's knobs; the typed headline sits on it.
function paperIn(): string {
	const s = sheet(7251);
	const edge: P[] = [[16, 52], [224, 52], [224, 92], [16, 92]];
	solid(s, edge, CREAM);
	const platen = roundRect(10, 90, 230, 100, 4);
	solid(s, platen, GREY);
	const marks = onAccent(s, () => {
		loop(s, edge, 1.2);
		loop(s, platen, 1.4);
		for (const x of [4, 236]) loop(s, ellipse(x, 95, 4, 6, 14), 1.1);
		shade(s, box(12, 96, 228, 99), -0.9, 3);
	});
	return finish(s, VIEW, [], marks);
}

// One printing roller, spun by CSS while the editor types.
function roller(): string {
	const s = sheet(7301);
	loop(s, ellipse(12, 12, 10, 10, 26), 1.3);
	loop(s, ellipse(12, 12, 2.4, 2.4, 10), 1);
	for (let i = 0; i < 6; i++) {
		const a = (i / 6) * Math.PI * 2;
		draw(s, [[12 + Math.cos(a) * 3, 12 + Math.sin(a) * 3], [12 + Math.cos(a) * 8.5, 12 + Math.sin(a) * 8.5]], 0.7);
	}
	return finish(s, '0 0 24 24', []);
}

// The front page under the headline: a rule under the masthead, the photo and the columns. 100 x 78.
function page(): string {
	const s = sheet(7401);
	const edge: P[] = [[1, 1], [99, 1], [99, 77], [1, 77]];
	solid(s, edge, CREAM);
	const marks = onAccent(s, () => {
		loop(s, edge, 1.1);
		draw(s, [[5, 12.5], [95, 12.5]], 0.9);
		draw(s, [[5, 14.5], [95, 14.5]], 0.5);
		loop(s, box(5, 52, 44, 73), 0.8);
		shade(s, box(6, 53, 43, 72), -0.9, 2.2);
		for (const x of [50, 74])
			for (let y = 54; y < 74; y += 3.2) draw(s, [[x, y], [x + 20, y]], 0.45);
	});
	// Stretched to each paper's own shape.
	return finish(s, '0 0 100 78', [], marks).replace('<svg ', '<svg preserveAspectRatio="none" ');
}

// Olu on the bench in a kufi: reading (frame 0), then looking up from a blank page (frame 1); hands are their own layer.
function olu(look: 'down' | 'up', seed: number): string {
	const s = sheet(seed);
	const marks: string[] = [];
	const cx = 120;
	const coat: P[] = [[cx - 30, 292], [cx - 14, 278], [cx + 14, 278], [cx + 30, 292], [cx + 32, 330], [cx - 32, 330]];
	const neck = box(cx - 5, 272, cx + 5, 280);
	dab(s, neck, DARK_SKIN);
	marks.push(onAccent(s, () => loop(s, neck, 0.9)));
	dab(s, coat, GREEN);
	marks.push(onAccent(s, () => loop(s, coat, 1.3)));
	marks.push(face(s, cx, 262, 12, 14, DARK_SKIN, look));
	const kufi: P[] = [[cx - 13, 256], ...arc(cx, 256, 13, 10, 180, 360, 12), [cx + 13, 256]];
	dab(s, kufi, CREAM);
	marks.push(onAccent(s, () => {
		loop(s, kufi, 1.2);
		for (const x of [-7, 0, 7]) loop(s, ellipse(cx + x, 251, 1.6, 1.6, 8), 0.6);
	}));
	// Shins down from the seat to his shoes on the pavement.
	for (const side of [-1, 1]) {
		const shin = box(cx + side * 14 - 6, 333, cx + side * 14 + 6, FLOOR - 5);
		dab(s, shin, BLUE);
		marks.push(onAccent(s, () => loop(s, shin, 1.1)));
		const shoe: P[] = [[cx + side * 14 - 7, FLOOR - 6], [cx + side * 14 + 7 + side * 4, FLOOR - 5], [cx + side * 14 + 8 + side * 4, FLOOR], [cx + side * 14 - 7, FLOOR]];
		loop(s, shoe, 1.3);
		shade(s, shoe, 0.1, 1.2);
	}
	return finish(s, VIEW, [], marks.join(''));
}

function oluSheet(): string {
	const frames = [olu('down', 7501), olu('up', 7501)];
	const inner = frames.map((svg, i) => svg.replace('<svg xmlns="http://www.w3.org/2000/svg"', `<svg x="${i * 240}" width="240" height="362"`));
	return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 480 362">${inner.join('')}</svg>`;
}

// His hands at the paper's two edges, thumbs on the front.
function hands(): string {
	const s = sheet(7601);
	const marks: string[] = [];
	for (const [x, side] of [[62, -1], [178, 1]] as const) {
		const palm: P[] = [[x - side * 2, 298], [x + side * 6, 300], [x + side * 7, 312], [x - side * 2, 314]];
		dab(s, palm, DARK_SKIN);
		const thumb = ellipse(x - side * 5, 304, 4, 2.6, 12);
		dab(s, thumb, DARK_SKIN);
		marks.push(onAccent(s, () => {
			loop(s, palm, 1);
			loop(s, thumb, 0.9);
		}));
	}
	return finish(s, VIEW, [], marks.join(''));
}

// The café's wooden holder clamped across the top of its paper.
function holder(): string {
	const s = sheet(7701);
	const pole = roundRect(128, 161, 232, 167, 3);
	dab(s, pole, WOOD);
	const marks = onAccent(s, () => {
		loop(s, pole, 1.2);
		draw(s, [[134, 164], [226, 164]], 0.5);
		for (const x of [128, 232]) loop(s, ellipse(x, 164, 4, 5, 14), 1);
	});
	return finish(s, VIEW, [], marks);
}

write('sh-press-street', street());
write('sh-press-editor', editor());
write('sh-press-sheet', paperIn());
write('sh-press-roller', roller());
write('sh-press-page', page());
write('sh-press-olu', oluSheet());
write('sh-press-hands', hands());
write('sh-press-holder', holder());
