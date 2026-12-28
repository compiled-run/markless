// The gym for the Storage "one key" erg race: the race screen on the wall with a lane for erg 4 and erg 5, and erg 4 side-on below it with its fan, rail, seat, handle and monitor.
import { arc, dab, dot, draw, loop, shade, sheet, write } from './kit.ts';
import type { P } from '../../components/figures/ink/ink.ts';
import { ellipse, roundRect } from '../../components/figures/ink/desk.ts';
import { BLUE, box, finish, onAccent } from './computed-chain-kit.ts';

// The scene is 240 x 200 with the floor at y 196. The race screen is x 24 to 216, y 8 to 74, its water x 52 to 166. Erg 4's fan is centred at (36, 150); its monitor face is x 56 to 98, y 92 to 120; the rail runs y 162 from x 54 to 232.
const FLOOR = 196;
const LCD = '#24302a';
const FRAME = '#4a4f55';
const FAN = '#c9c3b6';

const fill = (s: ReturnType<typeof sheet>, pts: P[], colour: string) =>
	void (s.wash += `<path fill="${colour}" d="M${pts.map(([x, y]) => `${x.toFixed(2)} ${y.toFixed(2)}`).join('L')}Z"/>`);

function gym(): string {
	const s = sheet(9501);
	const paper: P[][] = [];
	let marks = '';
	draw(s, [[0, FLOOR], [240, FLOOR + 0.4]], 1.8);
	const mat = box(8, FLOOR - 3, 236, FLOOR);
	fill(s, mat, '#5d7f9c');
	marks += onAccent(s, () => loop(s, mat, 1));

	// The race screen: a bezel, dark glass, and two lanes of water with buoy lines.
	const bezel = roundRect(24, 8, 216, 74, 3);
	fill(s, bezel, FRAME);
	const glass = box(28, 12, 212, 70);
	fill(s, glass, LCD);
	const water = [box(52, 18, 168, 38), box(52, 44, 168, 64)];
	for (const lane of water) fill(s, lane, BLUE);
	marks += onAccent(s, () => {
		loop(s, bezel, 1.8);
		for (const lane of water) loop(s, lane, 0.9);
		for (const y of [28, 54]) for (let x = 56; x < 166; x += 6) dot(s, x, y, 0.5);
		draw(s, [[160, 18], [160, 38]], 0.9);
		draw(s, [[160, 44], [160, 64]], 0.9);
	});

	// Erg 4: legs, the fan cage with its damper lever, the arm and monitor, the rail, the foot stretcher.
	const cage = ellipse(36, 150, 24, 24, 44);
	fill(s, cage, FAN);
	marks += onAccent(s, () => {
		loop(s, cage, 2);
		draw(s, [[18, 136], [24, 132]], 1.6);
		loop(s, ellipse(25, 131, 1.6, 1.6, 8), 0.8);
	});
	draw(s, [[24, 172], [14, FLOOR - 3]], 2);
	draw(s, [[48, 172], [58, FLOOR - 3]], 2);
	draw(s, [[8, FLOOR - 3], [64, FLOOR - 3]], 2.4);

	const arm: P[] = [[44, 128], [48, 112], [58, 104]];
	draw(s, arm, 2.2);
	const monitor = roundRect(56, 90, 100, 122, 3);
	fill(s, monitor, FRAME);
	const face = box(60, 94, 96, 114);
	fill(s, face, LCD);
	marks += onAccent(s, () => {
		loop(s, monitor, 1.6);
		for (const x of [64, 72, 80, 88]) loop(s, ellipse(x, 118, 1.6, 1.4, 8), 0.6);
	});

	const rail = box(54, 160, 232, 166);
	fill(s, rail, FRAME);
	marks += onAccent(s, () => loop(s, rail, 1.4));
	draw(s, [[226, 166], [230, FLOOR - 3]], 2);
	draw(s, [[220, FLOOR - 3], [238, FLOOR - 3]], 2.4);
	draw(s, [[54, 166], [48, 172]], 2);

	const plate: P[] = [[68, 132], [80, 130], [86, 160], [74, 162]];
	fill(s, plate, FAN);
	marks += onAccent(s, () => {
		loop(s, plate, 1.4);
		draw(s, [[70, 140], [82, 138]], 2);
		for (let y = 146; y < 158; y += 3) draw(s, [[74, y], [80, y - 1]], 0.4);
	});

	// The chain's hook on the fan housing, where the handle rests.
	draw(s, [[52, 144], [56, 144], [56, 148]], 1.3);
	shade(s, arc(36, 150, 24, 24, -30, 80, 10).concat(arc(36, 150, 18, 18, 80, -30, 10)), -0.9, 2);

	return finish(s, '0 0 240 200', paper, marks);
}

// The flywheel inside the cage, 40 x 40 round its centre: vanes and the hub, turned while the handle is pulled.
function fan(): string {
	const s = sheet(9521);
	loop(s, ellipse(20, 20, 18, 18, 36), 0.8);
	for (let i = 0; i < 12; i++) {
		const a = (i * 30 * Math.PI) / 180;
		const b = a + 0.35;
		draw(s, [[20 + Math.cos(a) * 5, 20 + Math.sin(a) * 5], [20 + Math.cos(b) * 16, 20 + Math.sin(b) * 16]], 0.8);
	}
	loop(s, ellipse(20, 20, 4, 4, 12), 1.2);
	return finish(s, '0 0 40 40', []);
}

// The seat, 28 x 14: a moulded pad on its carriage, sitting on the rail.
function seat(): string {
	const s = sheet(9531);
	const pad: P[] = [[2, 6], [8, 2], [20, 2], [26, 6], [24, 9], [4, 9]];
	dab(s, pad, '#5d7f9c');
	const marks = onAccent(s, () => {
		loop(s, pad, 1.5);
		loop(s, roundRect(6, 9, 22, 13, 1), 1.1);
		for (const x of [9, 19]) loop(s, ellipse(x, 12.5, 1.4, 1.4, 8), 0.7);
	});
	return finish(s, '0 0 28 14', [], marks);
}

// The handle seen side-on, 16 x 16: the grip's round end with the chain's shackle on its left.
function handle(): string {
	const s = sheet(9551);
	const grip = ellipse(10, 8, 5, 5, 18);
	dab(s, grip, '#2d2a24');
	const marks = onAccent(s, () => loop(s, grip, 1.4));
	draw(s, [[0, 8], [5, 8]], 1.2);
	loop(s, ellipse(10, 8, 6.4, 6.4, 18), 0.8);
	return finish(s, '0 0 16 16', [], marks);
}

// One link of the chain, 6 x 4, repeated along it.
function chain(): string {
	const s = sheet(9561);
	loop(s, roundRect(0.6, 0.8, 5.4, 3.2, 1.1), 0.7);
	return finish(s, '0 0 6 4', []);
}

// A boat for a lane, 28 x 10: a single scull with its two blades out.
function boat(): string {
	const s = sheet(9571);
	const hull: P[] = [[1, 5], [8, 3.6], [24, 3.8], [27, 5], [24, 6.2], [8, 6.4]];
	dab(s, hull, '#ffd84d');
	const marks = onAccent(s, () => {
		loop(s, hull, 1);
		draw(s, [[14, 5], [10, 0.6]], 0.8);
		draw(s, [[14, 5], [10, 9.4]], 0.8);
		dot(s, 15, 5, 1.4);
	});
	return finish(s, '0 0 28 10', [], marks);
}

write('storage-key-erg-gym', gym());
write('storage-key-erg-chain', chain());
write('storage-key-erg-fan', fan());
write('storage-key-erg-seat', seat());
write('storage-key-erg-handle', handle());
write('storage-key-erg-boat', boat());
