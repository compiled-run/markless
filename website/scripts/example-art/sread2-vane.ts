// The weather vane take on the shared read round: a vane on a roof peak, and wind chimes hanging from a porch beam.
import { PINK, YELLOW, arc, dab, dot, draw, loop, shade, sheet, write } from './kit.ts';
import { finish, onAccent } from './computed-chain-kit.ts';
import { ellipse } from '../../components/figures/ink/desk.ts';
import type { P } from '../../components/figures/ink/ink.ts';
import type { Sheet } from './kit.ts';

const ROOF = '#e8a27c';
const METAL = '#c4d2de';
const WOOD = '#d9b27c';
// The cross is seen from 25 degrees above: a north-south arm is squashed to this.
const TILT = Math.sin((25 * Math.PI) / 180);

// Capital letters, 8 tall, drawn with the pen; (x, y) is the letter's middle.
const LETTERS: Record<string, P[][]> = {
	N: [[[-3, 4], [-3, -4], [3, 4], [3, -4]]],
	E: [[[3, -4], [-3, -4], [-3, 4], [3, 4]], [[-3, 0], [2, 0]]],
	S: [[[3, -3], [1, -4.3], [-2, -4.2], [-3.2, -2.4], [-1.5, -0.5], [1.8, 0.6], [3.3, 2.4], [2, 4.2], [-1.2, 4.3], [-3.3, 3]]],
	W: [[[-4.5, -4], [-2.4, 4], [0, -1.5], [2.4, 4], [4.5, -4]]],
};

function letter(s: Sheet, name: string, x: number, y: number) {
	for (const stroke of LETTERS[name]!) draw(s, stroke.map(([dx, dy]) => [x + dx, y + dy] as P), 1.3);
}

// 160 x 360: the top of a barn, the post, the cross and its letters. The arrow turns at (80, 70).
function roof(): string {
	const s = sheet(23101);
	const gable: P[] = [[80, 214], [10, 288], [10, 360], [150, 360], [150, 288]];
	const left: P[] = [[80, 204], [80, 216], [4, 296], [-4, 296], [-4, 286]];
	const right: P[] = [[80, 204], [164, 286], [164, 296], [156, 296], [80, 216]];
	dab(s, gable, WOOD);
	dab(s, left, ROOF);
	dab(s, right, ROOF);
	const marks = onAccent(s, () => {
		loop(s, left, 1.8);
		loop(s, right, 1.8);
		for (let k = 1; k < 8; k++) {
			const t = k / 8;
			draw(s, [[80 - 84 * t, 204 + 82 * t], [80 - 76 * t, 216 + 80 * t]], 0.8);
			draw(s, [[80 + 84 * t, 204 + 82 * t], [80 + 76 * t, 216 + 80 * t]], 0.8);
		}
		draw(s, [[10, 288], [10, 360]], 1.6);
		draw(s, [[150, 288], [150, 360]], 1.6);
		for (let x = 24; x < 150; x += 14) draw(s, [[x, 216 + Math.abs(80 - x) * 1.02 + 4], [x + 0.4, 360]], 0.7);
		const door: P[] = [[62, 300], [98, 300], [98, 340], [62, 340]];
		loop(s, door, 1.5);
		draw(s, [[62, 300], [98, 340]], 1);
		draw(s, [[98, 300], [62, 340]], 1);
		shade(s, [[80, 222], [146, 290], [146, 358], [104, 358], [104, 296], [80, 296]], -0.8, 3.4);
	});
	// The post with a collar on the ridge, and a ball finial above the arrow.
	draw(s, [[79, 196], [79.4, 46]], 1.8);
	draw(s, [[81.2, 196], [81, 46]], 1.2);
	const collar: P[] = [[74, 194], [86, 194], [89, 206], [71, 206]];
	dab(s, collar, METAL);
	const metal = onAccent(s, () => loop(s, collar, 1.3));
	loop(s, ellipse(80, 40, 4.2, 4.6, 14), 1.4);
	dot(s, 80, 40, 1.8);
	// The cross: east and west across, north and south squashed into the distance.
	const arm = 54;
	const y = 146;
	draw(s, [[80 - arm, y], [80 + arm, y]], 1.4);
	draw(s, [[80, y - arm * TILT], [80, y + arm * TILT]], 1.4);
	for (const [x, at] of [[80 - arm, y], [80 + arm, y], [80, y - arm * TILT], [80, y + arm * TILT]] as P[]) dot(s, x, at, 1.8);
	letter(s, 'E', 80 + arm + 9, y);
	letter(s, 'W', 80 - arm - 10, y);
	letter(s, 'N', 90, y - arm * TILT - 2);
	letter(s, 'S', 90, y + arm * TILT + 3);
	return finish(s, '0 0 160 360', [gable, left, right, collar], marks + metal);
}

// 120 x 40, side on, pointing right; the post goes through (60, 20).
function arrowSide(): string {
	const s = sheet(23131);
	const head: P[] = [[92, 8], [119, 20], [92, 32], [98, 20]];
	// A swallowtail plate: tall, with a notch cut into its back edge.
	const fin: P[] = [[2, 3], [34, 9], [34, 31], [2, 37], [12, 20]];
	dab(s, head, PINK);
	dab(s, fin, PINK);
	const marks = onAccent(s, () => {
		loop(s, head, 1.6);
		loop(s, fin, 1.6);
		shade(s, [[6, 27], [32, 25], [32, 30], [6, 35]], -0.9, 2.2);
		shade(s, [[100, 23], [114, 21], [96, 31]], -0.9, 1.8);
	});
	draw(s, [[34, 19.2], [98, 19.6]], 2.2);
	draw(s, [[34, 21], [98, 21.2]], 1);
	return finish(s, '0 0 120 40', [head, fin], marks);
}

// 120 x 40, the arrow seen from above: the shaft and the thin edges of the head and the fin.
function arrowTop(): string {
	const s = sheet(23151);
	const head: P[] = [[96, 18.2], [119, 20], [96, 21.8]];
	dab(s, head, PINK);
	const marks = onAccent(s, () => loop(s, head, 1.1));
	draw(s, [[2, 20], [96, 20]], 1.9);
	draw(s, [[2, 18.6], [34, 19.2]], 1);
	draw(s, [[2, 21.4], [34, 20.8]], 1);
	return finish(s, '0 0 120 40', [head], marks);
}

const LONG = [112, 101, 91, 82, 74];

// 160 x 300: the porch beam coming in from the right, its hook, and the wooden disc the tubes hang from.
function beam(): string {
	const s = sheet(23171);
	const timber: P[] = [[40, 4], [160, 4], [160, 18], [40, 18]];
	dab(s, timber, WOOD);
	const disc = ellipse(80, 44, 40, 9, 32);
	const rim: P[] = [...arc(80, 44, 40, 9, 0, 180, 16), ...arc(80, 48, 40, 9, 180, 0, 16)];
	dab(s, rim, WOOD);
	dab(s, disc, WOOD);
	const wood = onAccent(s, () => {
		draw(s, [[160, 4], [40, 4], [40, 18], [160, 18]], 1.6);
		for (const y of [8, 13]) draw(s, [[46, y], [100, y + 0.6], [156, y - 0.4]], 0.7);
		loop(s, ellipse(46, 11, 2, 2.4, 8), 0.8);
		draw(s, arc(80, 48, 40, 9, 0, 180, 18), 1.4);
		loop(s, disc, 1.5);
		shade(s, [[42, 47], [118, 47], [114, 54], [46, 54]], -0.3, 2.2);
	});
	// The hook under the beam and the three strings that hold the disc.
	draw(s, [[80, 18], [80, 24], ...arc(80, 26.5, 2.5, 2.5, 270, 450, 8)], 1.4);
	for (const x of [46, 80, 114]) draw(s, [[80, 27], [x, x === 80 ? 36 : 44]], 0.9);
	return finish(s, '0 0 160 360', [timber, rim, disc], wood);
}

// Five tubes, 24 x 130 each, side by side: a string from the top middle, then the tube.
function tubes(): string {
	const s = sheet(23191);
	const bodies: P[][] = [];
	const marks: string[] = [];
	LONG.forEach((long, at) => {
		const x = at * 24 + 12;
		const body: P[] = [[x - 4.5, 10], [x + 4.5, 10], [x + 4.5, 10 + long], [x - 4.5, 10 + long]];
		bodies.push(body);
		dab(s, body, METAL);
		marks.push(onAccent(s, () => {
			loop(s, body, 1.4);
			draw(s, [[x + 1.8, 15], [x + 1.8, 5 + long]], 0.9);
			loop(s, ellipse(x, 10, 4.5, 1.5, 12), 0.9);
		}));
		draw(s, [[x, 0], [x, 10]], 0.9);
	});
	return finish(s, '0 0 120 130', bodies, marks.join(''));
}

// 40 x 240: the striker among the tubes, its string and the sail that catches the wind.
function sail(): string {
	const s = sheet(23211);
	const striker = ellipse(20, 70, 11, 3.6, 20);
	const blade: P[] = [[7, 196], [33, 196], [35, 236], [5, 236]];
	dab(s, striker, WOOD);
	dab(s, blade, YELLOW);
	const marks = onAccent(s, () => {
		loop(s, striker, 1.3);
		loop(s, blade, 1.5);
		shade(s, [[8, 218], [33, 218], [34, 235], [6, 235]], -0.8, 2.4);
		for (const y of [205, 212]) draw(s, [[11, y], [29, y + 0.5]], 0.7);
	});
	draw(s, [[20, 0], [20, 67]], 0.9);
	draw(s, [[20, 73], [20, 196]], 0.9);
	return finish(s, '0 0 40 240', [striker, blade], marks);
}

write('sread2-roof', roof());
write('sread2-arrow-side', arrowSide());
write('sread2-arrow-top', arrowTop());
write('sread2-beam', beam());
write('sread2-tubes', tubes());
write('sread2-sail', sail());
