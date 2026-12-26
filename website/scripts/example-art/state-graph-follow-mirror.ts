// The magic mirror for The state graph "a change updates only the parts that show it": the wall with the gilded mirror, its ledge, the card stand and the speech bubble; the face in the glass in three looks (asleep, talking with its mouth shut, talking with it open).
// Run from website/: node --experimental-strip-types scripts/example-art/state-graph-follow-mirror.ts
import { PINK, arc, dab, dot, draw, loop, shade, sheet, write } from './kit.ts';
import type { P } from '../../components/figures/ink/ink.ts';
import { ellipse, roundRect } from '../../components/figures/ink/desk.ts';
import { box, finish, onAccent } from './computed-chain-kit.ts';

// The scene is 240 x 336 with the floor at y 312. The glass is centred at (66, 150).
const FLOOR = 312;
const GOLD = '#e8c66a';
const GLASS = '#cfe0ea';
const WOOD = '#e3c08a';
const C: P = [66, 150];
export const FACE = { x: 26, y: 92, width: 80, height: 116 };
export const SHELF = { x: 140, top: 186, step: 30 };

const oval = (rx: number, ry: number, steps = 48) => ellipse(C[0], C[1], rx, ry, steps);

function wall(): string {
	const s = sheet(14001);
	draw(s, [[0, FLOOR], [240, FLOOR + 0.5]], 1.8);
	shade(s, box(0, FLOOR + 1.5, 240, 336), 0.6, 4);
	draw(s, [[0, 296], [240, 296.5]], 0.9);

	// The nail and the wire the mirror hangs from.
	dot(s, C[0], 34, 1.6);
	draw(s, [[C[0], 34], [32, 86]], 0.8);
	draw(s, [[C[0], 34], [100, 86]], 0.8);

	// The gilded frame: an oval band, a shell crest on top, curls at the sides and a drop at the foot.
	const frame = oval(52, 72);
	const crest: P[] = [[44, 82], [48, 66], [58, 58], [66, 54], [74, 58], [84, 66], [88, 82]];
	const foot: P[] = [[54, 218], [66, 236], [78, 218]];
	const curls = [ellipse(12, 150, 7, 12, 18), ellipse(120, 150, 7, 12, 18)];
	const glass = oval(40, 58);
	for (const part of [frame, crest, foot, ...curls]) dab(s, part, GOLD);
	dab(s, glass, GLASS);
	const gold = onAccent(s, () => {
		loop(s, frame, 1.9);
		loop(s, oval(46, 65), 1);
		loop(s, glass, 1.6);
		loop(s, crest, 1.5);
		for (const k of [0, 1, 2, 3]) draw(s, [[66, 80], [52 + k * 9, 62 + Math.abs(1.5 - k) * 4]], 0.7);
		loop(s, foot, 1.3);
		for (const curl of curls) {
			loop(s, curl, 1.3);
			draw(s, arc(curl[0]![0] - 7, 150, 3, 5, 0, 300, 10), 0.8);
		}
		for (let a = 0; a < 360; a += 30) {
			const r = (a * Math.PI) / 180;
			dot(s, C[0] + Math.cos(r) * 49, C[1] + Math.sin(r) * 68.5, 1.3);
		}
		shade(s, [...arc(C[0], C[1], 52, 72, -60, 60, 12), ...arc(C[0], C[1], 46, 65, 60, -60, 12)], -0.9, 1.5);
	});

	// The ledge under the mirror, where a question is held up.
	const ledge = box(20, 238, 112, 244);
	dab(s, ledge, WOOD);
	const ledgeInk = onAccent(s, () => {
		loop(s, ledge, 1.3);
		draw(s, [[30, 241], [60, 241.3]], 0.5);
	});
	for (const x of [30, 102]) draw(s, [[x, 244], [x + 4, 254], [x - 6, 254]], 1.1);

	// The speech bubble, its tail pointing at the face in the glass.
	const bubble = roundRect(126, 8, 236, 150, 14);
	const tail: P[] = [[140, 146], [100, 176], [158, 147]];
	const outline: P[] = [
		[140, 8], [222, 8], ...arc(222, 22, 14, 14, 270, 360, 6), [236, 136], ...arc(222, 136, 14, 14, 0, 90, 6),
		[158, 150], [100, 176], [140, 150], ...arc(140, 136, 14, 14, 90, 180, 6), [126, 22], ...arc(140, 22, 14, 14, 180, 270, 6),
	];
	loop(s, outline, 1.6);
	shade(s, [[236, 30], [239, 33], [239, 140], [228, 153], [222, 150], [236, 136]], -0.9, 1.6);

	// The stand the question cards wait on.
	const ledges: P[][] = [];
	for (let k = 0; k < 4; k++) {
		const y = SHELF.top + k * SHELF.step + 26;
		ledges.push(box(136, y, 240, y + 4));
	}
	const side: P[] = [[236, SHELF.top + 20], [240, SHELF.top + 20], [240, FLOOR], [236, FLOOR]];
	for (const part of [...ledges, side]) dab(s, part, WOOD);
	const stand = onAccent(s, () => {
		for (const part of [...ledges, side]) loop(s, part, 1.2);
	});
	for (const x of [138, 234]) draw(s, [[x, SHELF.top + 34], [x, FLOOR]], 1.3);
	return finish(s, '0 0 240 336', [bubble, tail, frame, crest, foot, ...curls, ledge], gold + ledgeInk + stand);
}

type Look = 'asleep' | 'shut' | 'open';

// The face, drawn on the glass in FACE's box: asleep with its eyes closed, or awake with a smug half-lid and a raised brow.
function face(look: Look): string {
	const s = sheet(14301);
	const awake = look !== 'asleep';
	if (awake) dab(s, ellipse(66, 150, 34, 50, 30), '#f6ecc4');
	const marks = onAccent(s, () => {
		// The head's outline, faint, as if under the glass.
		draw(s, [...arc(66, 146, 24, 34, 200, 340, 14)], 0.6);
		draw(s, [...arc(66, 150, 24, 40, 20, 160, 14)], 0.6);
		for (const [x, k] of [[54, -1], [78, 1]] as const) {
			if (awake) {
				loop(s, ellipse(x, 140, 7, 4.5, 16), 1.1);
				draw(s, [[x - 7, 138.5], [x + 7, 138.5]], 1.4);
				dot(s, x + 1, 141.5, 1.6);
				draw(s, k < 0 ? [[x - 8, 130], [x + 6, 129]] : [[x - 6, 128], [x + 2, 124], [x + 8, 127]], 1.2);
			} else {
				draw(s, arc(x, 139, 7, 3, 20, 160, 8), 1.1);
				draw(s, [[x - 7, 131], [x + 6, 130.5]], 1);
			}
		}
		draw(s, [[66, 144], [63, 158], [68, 159]], 0.9);
		if (look === 'asleep') draw(s, arc(66, 166, 9, 3, 20, 160, 10), 1.1);
		if (look === 'shut') draw(s, [[56, 170], [66, 171], [77, 168], [80, 165]], 1.2);
		if (look === 'open') {
			loop(s, [...arc(67, 170, 10, 6, 0, 180, 12), [57, 169], [77, 168]], 1.2);
			shade(s, arc(67, 170, 8, 4.5, 10, 170, 10), -0.9, 1.2);
		}
		for (const [x, y] of [[38, 112], [44, 104]] as P[]) draw(s, [[x, y], [x + 8, y - 6]], 0.6);
	});
	if (awake) {
		for (const x of [48, 84]) dab(s, ellipse(x, 154, 4, 2.4, 10), PINK);
	}
	return finish(s, `${FACE.x} ${FACE.y} ${FACE.width} ${FACE.height}`, [], marks);
}

// A question card, 96 x 26: a cream card with a pink edge, its corner turned.
function card(): string {
	const s = sheet(14501);
	const body: P[] = [[1, 1], [95, 1], [95, 25], [10, 25], [1, 17]];
	dab(s, body, '#fbf6ea');
	dab(s, box(1, 1, 95, 5), PINK);
	const marks = onAccent(s, () => {
		loop(s, body, 1.2);
		draw(s, [[1, 5], [95, 5]], 0.7);
		draw(s, [[1, 17], [10, 17], [10, 25]], 0.8);
	});
	return finish(s, '0 0 96 26', [body], marks);
}

function strip(): string {
	const looks: Look[] = ['asleep', 'shut', 'open'];
	const cells = looks.map((look, k) =>
		face(look).replace('<svg xmlns="http://www.w3.org/2000/svg"', `<svg x="${k * FACE.width}" y="0" width="${FACE.width}" height="${FACE.height}"`),
	);
	return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${FACE.width * 3} ${FACE.height}">${cells.join('')}</svg>`;
}

write('state-graph-mirror-wall', wall());
write('state-graph-mirror-face', strip());
write('state-graph-mirror-card', card());
