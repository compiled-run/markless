// The office suggestion box for API routes "a form can post straight to an endpoint": the box on the wall, an index card, the stamp, the cork board and its pins.
// Run from website/: node --experimental-strip-types scripts/example-art/api-form-r6-suggestion.ts
import { PINK, YELLOW, arc, dab, dot, draw, loop, shade, sheet, write } from './kit.ts';
import type { Sheet } from './kit.ts';
import type { P } from '../../components/figures/ink/ink.ts';
import { ellipse, roundRect } from '../../components/figures/ink/desk.ts';
import { finish, onAccent } from './computed-name-kit.ts';

const WOOD = '#d4a070';
const LID = '#c08c5c';
const GLOOM = '#3b2e28';
const BRASS = '#e8c66a';
const STEEL = '#c8ccd0';
const PAPER = '#fbf8ef';
const RULE = '#9fb8d8';
const RED = '#d9534f';
const CORK = '#d9b27c';
const FRAME = '#a8794f';
const BLUE = '#b8c9dc';
const GREEN = '#a9cf9a';

const fill = (s: Sheet, pts: P[], colour: string) =>
	void (s.wash += `<path fill="${colour}" d="M${pts.map(([x, y]) => `${x.toFixed(1)} ${y.toFixed(1)}`).join('L')}Z"/>`);

// Wood grain: short wavy lines across a panel, broken around holes (x0, y0, x1, y1).
type Hole = readonly [number, number, number, number];
function grain(s: Sheet, x0: number, x1: number, y0: number, y1: number, gap: number, holes: readonly Hole[] = []) {
	let row = 0;
	for (let y = y0 + gap; y < y1 - 2; y += gap, row++) {
		const start = x0 + 4 + ((row * 17) % 23);
		for (let x = start; x < x1 - 8; x += 34) {
			const end = Math.min(x + 18 + ((row * 7) % 9), x1 - 4);
			if (holes.some(([a, b, c, d]) => y > b - 1 && y < d + 1 && end > a - 1 && x < c + 1)) continue;
			draw(s, [[x, y], [(x + end) / 2, y + 0.8], [end, y - 0.3]], 0.5);
		}
	}
}

function screw(s: Sheet, x: number, y: number) {
	const head = ellipse(x, y, 2.2, 2.2, 12);
	fill(s, head, STEEL);
	loop(s, head, 0.8);
	draw(s, [[x - 1.4, y - 0.6], [x + 1.4, y + 0.6]], 0.6);
}

// The wall: the box (front 34..166 x 22..128, slot 62..138 x 39..49), its padlock, the pencil on its string, two blank cards behind the one you write on, and the ledge they stand on.
function wall(): string {
	const s = sheet(66001);
	const marks = onAccent(s, () => {
		// Two blank cards behind the writing card (which is drawn by itself at 30..150 x 146..226).
		for (const [dx, dy, tilt] of [[9, -7, 2.4], [4, -3, -1.8]] as const) {
			const t = tilt;
			const back: P[] = [[30 + dx, 146 + dy - t], [150 + dx, 146 + dy + t], [150 + dx - t * 0.4, 226], [30 + dx + t * 0.4, 226]];
			fill(s, back, PAPER);
			draw(s, [[34 + dx, 152 + dy], [146 + dx, 152 + dy + t * 0.9]], 0.7);
			loop(s, back, 1.1);
		}
		// The ledge the cards stand on, on two brackets.
		const ledge = roundRect(20, 226, 162, 234, 1.5, 3);
		dab(s, ledge, LID);
		loop(s, ledge, 1.4);
		for (const x of [34, 146]) {
			const bracket: P[] = [[x - 3, 234], [x + 3, 234], [x + 3, 246], [x - 3, 238]];
			dab(s, bracket, FRAME);
			loop(s, bracket, 1);
		}
		// The box: a lid band over the front.
		const front = roundRect(34, 22, 166, 128, 2, 3);
		dab(s, front, WOOD);
		grain(s, 34, 166, 22, 128, 7, [[56, 34, 144, 54], [60, 64, 140, 86], [88, 102, 112, 130]]);
		shade(s, [[150, 24], [165, 24], [165, 127], [150, 127]], -1.1, 2.6);
		loop(s, front, 1.6);
		const lid: P[] = [[28, 12], [172, 12], [174, 24], [26, 24]];
		dab(s, lid, LID);
		loop(s, lid, 1.5);
		draw(s, [[30, 17], [170, 17.4]], 0.5);
		for (const [x, y] of [[42, 32], [158, 32], [42, 118], [158, 118]] as const) screw(s, x, y);
		// The slot, with a bevelled lip.
		const lip = roundRect(58, 36, 142, 52, 3, 3);
		dab(s, lip, LID);
		loop(s, lip, 1.2);
		const slot = roundRect(63, 40, 137, 48, 2, 3);
		fill(s, slot, GLOOM);
		loop(s, slot, 1.3);
		// The plaque the word sits on.
		const plaque = roundRect(60, 64, 140, 86, 2, 3);
		fill(s, plaque, BRASS);
		loop(s, plaque, 1.2);
		for (const [x, y] of [[64, 75], [136, 75]] as const) dot(s, x, y, 1.1);
		// The hasp and the padlock hanging off it.
		const hasp = roundRect(93, 102, 107, 120, 1.5, 3);
		fill(s, hasp, STEEL);
		loop(s, hasp, 1.1);
		draw(s, arc(100, 122, 5.5, 7, 180, 360, 12), 2.2);
		const lock = roundRect(90, 121, 110, 140, 3, 3);
		fill(s, lock, BRASS);
		shade(s, [[103, 123], [109, 123], [109, 139], [103, 139]], -1.1, 2);
		loop(s, lock, 1.4);
		dot(s, 100, 129, 1.6);
		draw(s, [[100, 130], [100, 134]], 1.2);
		// The screw eye on the side the string is tied to.
		loop(s, ellipse(169.5, 110, 2.6, 2.6, 12), 1);
		// The pencil, point down.
		const body: P[] = [[173, 156], [181, 156], [181, 202], [173, 202]];
		dab(s, body, YELLOW);
		draw(s, [[177, 157], [177, 201]], 0.5);
		loop(s, body, 1.2);
		const ferrule = roundRect(172.6, 151, 181.4, 157, 0.8, 2);
		fill(s, ferrule, STEEL);
		loop(s, ferrule, 1);
		const rubber = roundRect(173, 146, 181, 152, 2, 3);
		fill(s, rubber, '#e9b3a0');
		loop(s, rubber, 1);
		const wood: P[] = [[173, 202], [181, 202], [177, 213]];
		fill(s, wood, '#f1d9b5');
		loop(s, wood, 1);
		fill(s, [[175.6, 209], [178.4, 209], [177, 213.4]], '#2d2a24');
	});
	// The string, on the bare wall, from the screw eye to the pencil's end.
	draw(s, [[171.5, 111], [178, 122], [180, 136], [178.5, 148]], 0.8);
	return finish(s, '0 0 200 250', [], marks);
}

// The slot's lip in pink once there is something to post, 88 x 22, laid over the wall at (56, 33).
function lit(): string {
	const s = sheet(66051);
	const marks = onAccent(s, () => {
		const lip = roundRect(2, 3, 86, 19, 3, 3);
		fill(s, lip, PINK);
		loop(s, lip, 1.3);
		const slot = roundRect(7, 7, 81, 15, 2, 3);
		fill(s, slot, GLOOM);
		loop(s, slot, 1.3);
	});
	return finish(s, '0 0 88 22', [], marks);
}

// An index card, 120 x 80: a red rule under the top line, blue rules below.
function card(): string {
	const s = sheet(66101);
	const face: P[] = [[1.5, 1.5], [118.5, 1.2], [118.6, 78.6], [1.4, 78.4]];
	const marks = onAccent(s, () => {
		fill(s, face, PAPER);
		loop(s, face, 1.2);
	});
	const rules =
		`<path fill="${RED}" d="M4 17.2h112v.8H4z"/>` +
		[31, 45, 59, 73].map((y) => `<path fill="${RULE}" d="M4 ${y}h112v.6H4z"/>`).join('');
	return finish(s, '0 0 120 80', [], marks).replace('<path class="oah"', `${rules}<path class="oah"`);
}

// The red rubber stamp's box, 60 x 28.
function stamp(): string {
	const s = sheet(66201);
	loop(s, roundRect(3, 3, 57, 25, 3, 3), 2.4);
	loop(s, roundRect(6.5, 6.5, 53.5, 21.5, 2, 3), 0.9);
	return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 60 28"><path fill="${RED}" opacity=".92" d="${s.ink}"/></svg>`;
}

// The cork board in its frame, 200 x 214, with a paper strip for its heading.
function board(): string {
	const s = sheet(66301);
	const marks = onAccent(s, () => {
		const frame = roundRect(4, 6, 196, 210, 2, 3);
		dab(s, frame, FRAME);
		loop(s, frame, 1.6);
		const cork = roundRect(13, 15, 187, 201, 1.5, 3);
		fill(s, cork, CORK);
		for (let i = 0; i < 260; i++) {
			const x = 16 + ((i * 53.7) % 168);
			const y = 18 + ((i * 31.3 + (i % 7) * 11) % 180);
			dot(s, x, y, 0.35 + (i % 3) * 0.15);
		}
		loop(s, cork, 1.2);
		for (const [x, y] of [[8.5, 10.5], [191.5, 10.5], [8.5, 205.5], [191.5, 205.5]] as const) dot(s, x, y, 1.2);
		const strip: P[] = [[64, 21], [136, 20], [137, 37], [63, 38]];
		fill(s, strip, PAPER);
		loop(s, strip, 1.1);
		for (const [x, y] of [[68, 24], [132, 23.5]] as const) {
			fill(s, ellipse(x, y, 2, 2, 10), BLUE);
			loop(s, ellipse(x, y, 2, 2, 10), 0.7);
		}
	});
	return finish(s, '0 0 200 214', [], marks);
}

// Push pins from the front, 14 x 14 each, side by side: blue, green, yellow, and pink for yours.
function pins(): string {
	const s = sheet(66401);
	const marks = onAccent(s, () => {
		[BLUE, GREEN, YELLOW, PINK].forEach((colour, i) => {
			const x = 7 + i * 14;
			const head = ellipse(x, 6.5, 5, 4.6, 16);
			fill(s, head, colour);
			loop(s, head, 1.1);
			fill(s, ellipse(x - 1, 5.4, 1.6, 1.2, 8), PAPER);
			draw(s, [[x, 11], [x + 0.6, 13.4]], 1);
		});
	});
	return finish(s, '0 0 56 14', [], marks);
}

write('api-form-r6-6-wall', wall());
write('api-form-r6-6-lit', lit());
write('api-form-r6-6-card', card());
write('api-form-r6-6-stamp', stamp());
write('api-form-r6-6-board', board());
write('api-form-r6-6-pins', pins());
