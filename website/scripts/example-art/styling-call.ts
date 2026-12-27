// The video call for the Styling "the look changes when the state does" sample: four colleagues in their tiles, calm and hearing the dog; your own tile; the dog, barking and lying down; the speaking frame with the barks; and the mic, with its slash.
import { PINK, YELLOW, arc, dab, dot, draw, guy, loop, shade, sheet, write } from './kit.ts';
import type { Guy } from './kit.ts';
import type { P } from '../../components/figures/ink/ink.ts';
import { ellipse, roundRect } from '../../components/figures/ink/desk.ts';
import { BLUE, GREEN, RED, box, finish, onAccent } from './computed-chain-kit.ts';

// A colleague's tile is 120 x 84; the person sits in the middle, cut off at the chest.
const TILE: [number, number] = [120, 84];

type Mood = Pick<Guy, 'eyes' | 'mouth'>;
type Colleague = { look: Guy; heard: Mood; room: (s: ReturnType<typeof sheet>, x: number, y: number) => string };

const plant = (s: ReturnType<typeof sheet>, x: number, y: number) => {
	draw(s, [[x + 8, y + 30], [x + 96, y + 30]], 0.8);
	const pot: P[] = [[x + 92, y + 46], [x + 108, y + 46], [x + 106, y + 62], [x + 94, y + 62]];
	dab(s, pot, RED);
	let marks = onAccent(s, () => loop(s, pot, 1.1));
	for (const [dx, dy] of [[-8, -14], [0, -18], [8, -12]] as const) {
		const leaf: P[] = [[x + 100, y + 46], [x + 100 + dx - 3, y + 46 + dy / 2], [x + 100 + dx, y + 46 + dy], [x + 100 + dx + 3, y + 46 + dy / 2]];
		dab(s, leaf, GREEN);
		marks += onAccent(s, () => loop(s, leaf, 0.9));
	}
	return marks;
};

const shelf = (s: ReturnType<typeof sheet>, x: number, y: number) => {
	for (const sy of [24, 48]) draw(s, [[x + 6, y + sy], [x + 30, y + sy]], 1);
	let marks = '';
	[BLUE, YELLOW, PINK, GREEN].forEach((c, i) => {
		const book = box(x + 8 + i * 5, y + 10 + (i % 2) * 2, x + 12 + i * 5, y + 24);
		dab(s, book, c);
		marks += onAccent(s, () => loop(s, book, 0.8));
	});
	draw(s, [[x + 92, y + 70], [x + 112, y + 70]], 0.8);
	return marks;
};

const blinds = (s: ReturnType<typeof sheet>, x: number, y: number) => {
	loop(s, box(x + 86, y + 10, x + 112, y + 44), 1);
	for (let yy = y + 15; yy < y + 44; yy += 5) draw(s, [[x + 87, yy], [x + 111, yy + 0.3]], 0.5);
	return '';
};

const poster = (s: ReturnType<typeof sheet>, x: number, y: number) => {
	const sheetBox = box(x + 8, y + 10, x + 28, y + 36);
	dab(s, sheetBox, YELLOW);
	const marks = onAccent(s, () => {
		loop(s, sheetBox, 1);
		draw(s, arc(x + 18, y + 26, 5, 5, 180, 360, 8), 0.8);
	});
	draw(s, [[x + 102, y + 8], [x + 102, y + 26]], 0.7);
	loop(s, [...arc(x + 102, y + 32, 8, 7, 180, 360, 10)], 1);
	return marks;
};

const PEOPLE: Colleague[] = [
	{ look: { seed: 8101, hair: 'long', eyes: 'dots', mouth: 'smile', top: 'crew', accent: [PINK, 'chest'] }, heard: { eyes: 'angry', mouth: 'wobble' }, room: plant },
	{ look: { seed: 8111, hair: 'flat', glasses: true, beard: 'full', eyes: 'dots', mouth: 'flat', top: 'blazer' }, heard: { eyes: 'angry', mouth: 'frown' }, room: shelf },
	{ look: { seed: 8121, head: [22, 23], hair: 'curly', eyes: 'dots', mouth: 'smile', top: 'hoodie', accent: [YELLOW, 'chest'] }, heard: { eyes: 'wide', mouth: 'grin' }, room: blinds },
	{ look: { seed: 8131, hair: 'quiff', eyes: 'lids', mouth: 'flat', top: 'tee', accent: [BLUE, 'chest'] }, heard: { eyes: 'lids', mouth: 'flat' }, room: poster },
];

/** A guy drawing placed into a box of a bigger sheet. */
const placed = (drawing: string, x: number, y: number, size: number) => drawing.replace('<svg ', `<svg x="${x}" y="${y}" width="${size}" height="${size}" `);

/** The tile's own frame, drawn the same in every tile. */
const frame = (s: ReturnType<typeof sheet>, x: number, y: number, w: number, h: number) => loop(s, roundRect(x + 2, y + 2, x + w - 2, y + h - 2, 6), 1.5);

function faces(): string {
	const s = sheet(8001);
	let marks = '';
	let people = '';
	PEOPLE.forEach((person, k) => {
		for (const row of [0, 1]) {
			const [x, y] = [k * TILE[0], row * TILE[1]];
			marks += person.room(s, x, y);
			frame(s, x, y, ...TILE);
			const look = row ? { ...person.look, ...person.heard } : person.look;
			people += `<svg x="${x}" y="${y}" width="${TILE[0]}" height="${TILE[1]}" overflow="hidden">${placed(guy(look), 8, 2, 104)}</svg>`;
			if (k === 3) for (const [dx, dy, r] of [[82, 22, 4], [90, 14, 3]] as const) draw(s, [[x + dx, y + dy], [x + dx + r, y + dy], [x + dx, y + dy + r], [x + dx + r, y + dy + r]], 0.9);
			if (row && k < 2) for (const side of [-1, 1]) draw(s, arc(x + 60 + side * 32, y + 44, 4, 7, side < 0 ? 120 : -60, side < 0 ? 240 : 60, 6), 0.9);
			if (row && k === 2) {
				const heart: P[] = [[x + 88, y + 20], [x + 84, y + 14], [x + 86, y + 10], [x + 88, y + 12], [x + 90, y + 10], [x + 92, y + 14]];
				dab(s, heart, PINK);
				marks += onAccent(s, () => loop(s, heart, 0.8));
			}
		}
	});
	return finish(s, `0 0 ${TILE[0] * 4} ${TILE[1] * 2}`, [], marks).replace('</svg>', `${people}</svg>`);
}

// Your tile is 240 x 120: you on the left in a headset, a window behind; the dog stands in its own picture on the right.
function you(): string {
	const s = sheet(8201);
	let marks = '';
	frame(s, 0, 0, 240, 120);
	const pane = box(150, 14, 222, 60);
	dab(s, pane, BLUE);
	marks += onAccent(s, () => {
		loop(s, pane, 1.2);
		draw(s, [[186, 14], [186, 60]], 0.9);
		draw(s, [[150, 37], [222, 37]], 0.9);
	});
	draw(s, [[146, 62], [226, 62]], 1.2);
	draw(s, [[6, 92], [234, 92]], 0.8);
	shade(s, [[8, 94], [232, 94], [232, 116], [8, 116]], -0.9, 3.4);
	const me = guy({ seed: 8211, hair: 'messy', eyes: 'wide', mouth: 'grin', top: 'tee', accent: [YELLOW, 'chest'] });
	const headset = sheet(8221);
	draw(headset, arc(60, 50, 27, 30, 190, 350, 14), 2);
	for (const side of [-1, 1]) loop(headset, roundRect(60 + side * 26 - 4, 44, 60 + side * 26 + 4, 60, 3), 1.6);
	draw(headset, [[34, 58], [38, 70], [50, 76]], 1.4);
	loop(headset, ellipse(52, 76, 3, 2.4, 10), 1.2);
	const set = `<path class="i" d="${headset.ink}"/>`;
	return finish(s, '0 0 240 120', [], marks).replace('</svg>', `${placed(me.replace('</svg>', `${set}</svg>`), 20, 4, 110)}</svg>`);
}

// The dog, 80 x 70 frames: sitting up barking with its mouth wide open, then lying down asleep.
function dog(): string {
	const s = sheet(8301);
	let marks = '';
	const fur = '#e8cfa6';
	// Barking.
	const body: P[] = [[30, 66], [28, 48], [34, 36], [48, 34], [60, 44], [64, 66]];
	const head: P[] = [[14, 22], [20, 12], [32, 8], [44, 12], [48, 24], [42, 34], [30, 36], [20, 32]];
	const snout: P[] = [[3, 22], [14, 15], [22, 19], [21, 26], [5, 27]];
	const jaw: P[] = [[7, 33], [19, 29], [22, 33], [10, 37]];
	const ear: P[] = [[34, 10], [42, 4], [48, 12], [44, 22]];
	const tail: P[] = [[62, 52], [70, 40], [74, 38], [68, 54]];
	for (const part of [tail, body, head, snout, jaw, ear]) dab(s, part, fur);
	const mouth: P[] = [[5, 27], [21, 26], [19, 29], [7, 33]];
	dab(s, mouth, RED);
	marks += onAccent(s, () => {
		for (const part of [tail, body, head, snout, jaw, ear]) loop(s, part, 1.4);
		loop(s, mouth, 1.1);
		dot(s, 5, 21, 1.6);
		dot(s, 28, 18, 1.4);
		draw(s, [[24, 14], [31, 13]], 0.9);
		for (const x of [34, 46]) draw(s, [[x, 56], [x, 66]], 1.2);
		draw(s, [[30, 66], [64, 66]], 1.2);
		shade(s, [[50, 40], [60, 46], [63, 64], [52, 64]], -0.9, 2.2);
		const collar: P[] = [[30, 34], [42, 32], [43, 36], [31, 38]];
		loop(s, collar, 1);
	});
	const tag = ellipse(37, 40, 2.4, 2.4, 8);
	dab(s, tag, YELLOW);
	marks += onAccent(s, () => loop(s, tag, 0.8));
	// Lying down.
	const lying: P[] = [[94, 66], [96, 54], [110, 50], [140, 50], [152, 58], [154, 66]];
	const lhead: P[] = [[86, 58], [92, 48], [104, 46], [112, 52], [110, 64], [94, 66]];
	const lear: P[] = [[100, 48], [108, 44], [112, 52], [106, 58]];
	for (const part of [lying, lhead, lear]) dab(s, part, fur);
	marks += onAccent(s, () => {
		for (const part of [lying, lhead, lear]) loop(s, part, 1.4);
		draw(s, [[92, 56], [97, 57]], 1);
		dot(s, 87, 58, 1.5);
		draw(s, [[150, 64], [158, 60], [156, 66]], 1.1);
		draw(s, [[86, 66], [156, 66]], 1.2);
	});
	for (const [x, y, r] of [[118, 34, 4], [126, 26, 3]] as const) draw(s, [[x, y], [x + r, y], [x, y + r], [x + r, y + r]], 1);
	return finish(s, '0 0 160 70', [], marks);
}

// The speaking frame round your tile, and the barks out of the dog's mouth: they share your tile's 240 x 120 box.
function rings(): string {
	const s = sheet(8401);
	const edge = roundRect(0.5, 0.5, 239.5, 119.5, 7.5);
	const green = sheet(8411);
	loop(green, edge, 2.6);
	loop(green, roundRect(4, 4, 236, 116, 5), 1);
	for (const r of [8, 14, 20]) draw(s, arc(146, 80, r, r * 1.1, 150, 230, 8), 1.4);
	return finish(s, '0 0 240 120', []).replace('</svg>', `<path fill="#5aa45a" d="${green.ink}"/></svg>`);
}

// The mic, 24 x 24: on the left as it is, on the right its slash alone.
function mic(): string {
	const s = sheet(8501);
	loop(s, roundRect(8, 2, 16, 15, 4), 1.4);
	draw(s, arc(12, 11, 7, 7, 0, 180, 10), 1.3);
	draw(s, [[12, 18], [12, 22]], 1.3);
	draw(s, [[8, 22], [16, 22]], 1.3);
	const slash = sheet(8511);
	draw(slash, [[27, 22], [45, 2]], 2.2);
	return finish(s, '0 0 48 24', []).replace('</svg>', `<path fill="${RED}" d="${slash.ink}"/></svg>`);
}

write('st-call-faces', faces());
write('st-call-you', you());
write('st-call-dog', dog());
write('st-call-rings', rings());
write('st-call-mic', mic());
