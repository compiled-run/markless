// The loot chest for the Conditionals "@else if" variants: a chest washed up on a beach, shut or open, what it holds, and the die you set.
import { PINK, YELLOW, arc, dab, dot, draw, loop, shade, sheet, write } from './kit.ts';
import type { P } from '../../components/figures/ink/ink.ts';
import { ellipse } from '../../components/figures/ink/desk.ts';
import { BLUE, GREEN, finish, onAccent, wave } from './computed-chain-kit.ts';

// The scene is 240 x 170, the sand at y 150; the chest's body is x 92 to 148, y 120 to 150.
const SAND = 150;
const VIEW = '0 0 240 170';
const WOOD = '#e3c08d';
const body = (): P[] => [[92, 120], [148, 120], [148, SAND], [92, SAND]];

function beach(): string {
	const s = sheet(7301);
	// The sun, the sea and its waves, a gull.
	const sun = ellipse(36, 30, 14, 14, 20);
	dab(s, sun, YELLOW);
	const sunInk = onAccent(s, () => loop(s, sun, 1.3));
	for (let i = 0; i < 8; i++) {
		const a = (i * Math.PI) / 4 + 0.3;
		draw(s, [[36 + Math.cos(a) * 19, 30 + Math.sin(a) * 19], [36 + Math.cos(a) * 25, 30 + Math.sin(a) * 25]], 0.9);
	}
	draw(s, [[0, 104], [240, 104.5]], 1.3);
	for (const [x0, x1, y] of [[10, 70, 114], [150, 220, 112], [60, 130, 124], [170, 236, 128], [4, 50, 134]] as const) draw(s, wave(x0, x1, y, 1.4, 12), 0.9);
	draw(s, [[150, 40], [155, 36], [160, 40], [165, 36], [170, 40]], 1);
	draw(s, [[0, SAND], [240, SAND + 0.5]], 1.8);
	for (let i = 0; i < 26; i++) dot(s, (i * 37) % 236 + 2, SAND + 5 + ((i * 13) % 14), 0.7);

	// A palm on the right, leaning a little, with coconuts.
	draw(s, [[204, SAND], [206, 120], [210, 90], [214, 62]], 1.6);
	draw(s, [[214, SAND], [214, 120], [217, 90], [220, 62]], 1.6);
	for (const y of [136, 120, 104, 88, 74]) draw(s, [[205 + (SAND - y) * 0.05, y], [214 + (SAND - y) * 0.08, y - 3]], 0.8);
	for (const [dx, dy] of [[-38, 8], [-26, -14], [6, -20], [26, -6], [30, 16]] as P[]) {
		const tip: P = [217 + dx, 60 + dy];
		const mid: P = [217 + dx * 0.5, 52 + dy * 0.4 - 6];
		const leaf: P[] = [[217, 60], mid, tip, [mid[0] + 2, mid[1] + 6]];
		dab(s, leaf, GREEN);
	}
	const leafInk = onAccent(s, () => {
		for (const [dx, dy] of [[-38, 8], [-26, -14], [6, -20], [26, -6], [30, 16]] as P[]) {
			const tip: P = [217 + dx, 60 + dy];
			const mid: P = [217 + dx * 0.5, 52 + dy * 0.4 - 6];
			draw(s, [[217, 60], mid, tip], 1.2);
			draw(s, [tip, [mid[0] + 2, mid[1] + 6], [217, 62]], 1);
		}
	});
	for (const x of [212, 220]) loop(s, ellipse(x, 66, 3.6, 3.6, 10), 1.1);

	// A starfish and a shell on the sand.
	draw(s, [[30, 158], [36, 162], [42, 156], [38, 163], [42, 168], [36, 165], [30, 168], [33, 162], [30, 158]], 1);
	draw(s, arc(176, 160, 6, 5, 180, 360, 10).concat([[170, 160], [182, 160]]), 1);
	return finish(s, VIEW, [sun], sunInk + leafInk);
}

// The chest shut: a domed lid, iron bands and a lock plate.
function shut(): string {
	const s = sheet(7331);
	const lid: P[] = [[90, 121], ...arc(120, 121, 30, 18, 180, 360, 16)];
	dab(s, body(), WOOD);
	dab(s, lid, WOOD);
	const marks = onAccent(s, () => {
		loop(s, body(), 1.6);
		loop(s, lid, 1.5);
		for (const x of [102, 138]) draw(s, [[x, SAND], [x, 121 - Math.sqrt(1 - ((x - 120) / 30) ** 2) * 18]], 1.2);
		loop(s, [[114, 116], [126, 116], [126, 130], [114, 130]], 1.2);
		dot(s, 120, 122, 1.6);
		draw(s, [[120, 123], [120, 127]], 1.2);
		shade(s, [[93, 136], [147, 136], [147, 149], [93, 149]], -0.9, 2.6);
	});
	return finish(s, VIEW, [], marks);
}

// The chest open: the lid tipped back on its hinge shows its inside, over a dark gap.
function open(): string {
	const s = sheet(7361);
	const lid: P[] = [[94, 114], [90, 92], ...arc(120, 92, 30, 14, 180, 360, 14), [146, 114]];
	const gap: P[] = [[92, 113], [148, 113], [148, 121], [92, 121]];
	dab(s, body(), WOOD);
	dab(s, lid, WOOD);
	const marks = onAccent(s, () => {
		loop(s, lid, 1.4);
		shade(s, [[96, 112], [93, 94], [147, 94], [144, 112]], -0.6, 2);
		for (const x of [102, 138]) draw(s, [[x + (x < 120 ? -1 : 1), 113], [x + (x < 120 ? -2 : 2), 82]], 1.1);
		loop(s, body(), 1.6);
		for (const x of [102, 138]) draw(s, [[x, SAND], [x, 121]], 1.2);
		loop(s, [[114, 120], [126, 120], [126, 132], [114, 132]], 1.2);
		shade(s, [[93, 138], [147, 138], [147, 149], [93, 149]], -0.9, 2.6);
	});
	return finish(s, VIEW, [], marks, [gap]);
}

// What rises out of the open chest; each is drawn over the open chest.
function sword(): string {
	const s = sheet(7401);
	const blade: P[] = [[116, 104], [116, 34], [120, 24], [124, 34], [124, 104]];
	const guard: P[] = [[104, 104], [136, 104], [136, 110], [104, 110]];
	const grip: P[] = [[117, 110], [123, 110], [123, 124], [117, 124]];
	const pommel = ellipse(120, 127, 4, 4, 12);
	dab(s, blade, BLUE);
	for (const part of [guard, grip, pommel]) dab(s, part, YELLOW);
	const marks = onAccent(s, () => {
		loop(s, blade, 1.4);
		draw(s, [[120, 32], [120, 100]], 0.8);
		loop(s, guard, 1.3);
		loop(s, grip, 1.1);
		for (const y of [114, 118]) draw(s, [[117, y], [123, y + 2]], 0.7);
		loop(s, pommel, 1.1);
	});
	// The shine round it, short dashes out from the blade.
	for (let i = 0; i < 10; i++) {
		const a = (i * Math.PI) / 5 + 0.2;
		const [cx, cy] = [120, 62];
		draw(s, [[cx + Math.cos(a) * 30, cy + Math.sin(a) * 34], [cx + Math.cos(a) * 40, cy + Math.sin(a) * 44]], 1.1);
	}
	for (const [x, y] of [[92, 40], [150, 30], [154, 78]] as P[]) {
		draw(s, [[x - 4, y], [x + 4, y]], 1);
		draw(s, [[x, y - 4], [x, y + 4]], 1);
	}
	return finish(s, VIEW, [], marks);
}

function shield(): string {
	const s = sheet(7431);
	const face: P[] = [[96, 54], [120, 46], [144, 54], [142, 86], [120, 110], [98, 86]];
	const band: P[] = [[116, 50], [124, 50], [124, 104], [116, 104]];
	dab(s, face, GREEN);
	dab(s, band, YELLOW);
	const marks = onAccent(s, () => {
		loop(s, face, 1.6);
		loop(s, band, 1.1);
		draw(s, [[100, 70], [140, 70]], 1.1);
		for (const [x, y] of [[104, 60], [136, 60], [106, 84], [134, 84]] as P[]) dot(s, x, y, 1.4);
		shade(s, [[124, 52], [142, 56], [140, 86], [124, 104]], -0.9, 2.6);
	});
	return finish(s, VIEW, [], marks);
}

// One odd sock, striped, with a hole in the toe.
function sock(): string {
	const s = sheet(7461);
	const shape: P[] = [[108, 62], [128, 62], [128, 100], [140, 104], [144, 114], [136, 120], [114, 118], [108, 106]];
	dab(s, shape, PINK);
	const marks = onAccent(s, () => {
		loop(s, shape, 1.5);
		for (const y of [70, 78, 86]) draw(s, [[108, y], [128, y]], 1.1);
		loop(s, ellipse(136, 113, 3.4, 2.6, 10), 1);
		draw(s, arc(118, 62, 10, 2.4, 0, 180, 8), 0.9);
	});
	// A fly circling the sock.
	draw(s, [[150, 74], [156, 70], [160, 76], [154, 80], [150, 74]], 0.7);
	loop(s, ellipse(160, 66, 2, 1.6, 8), 0.9);
	draw(s, arc(158, 63, 3, 2, 180, 330, 6), 0.7);
	draw(s, arc(162, 63, 3, 2, 210, 360, 6), 0.7);
	return finish(s, VIEW, [], marks);
}

// The die: a twenty-sided die seen face on, 44 x 44; its number is printed over the middle face.
function die(): string {
	const s = sheet(7501);
	const hex: P[] = Array.from({ length: 6 }, (_, i) => {
		const a = ((i * 60 - 90) * Math.PI) / 180;
		return [22 + Math.cos(a) * 20, 22 + Math.sin(a) * 20] as P;
	});
	const face: P[] = [[22, 10], [34, 30], [10, 30]];
	dab(s, face, '#fbf6ea');
	const faceInk = onAccent(s, () => loop(s, face, 1.2));
	loop(s, hex, 1.6);
	for (const [a, b] of [[0, 0], [1, 0], [1, 1], [2, 1], [3, 1], [3, 2], [4, 2], [5, 2], [5, 0]] as const) draw(s, [hex[a]!, face[b]!], 0.9);
	shade(s, [hex[1]!, hex[2]!, hex[3]!, face[1]!], -0.9, 2.2);
	return finish(s, '0 0 44 44', [hex], faceInk);
}

write('elseif-chest-beach', beach());
write('elseif-chest-shut', shut());
write('elseif-chest-open', open());
write('elseif-chest-sword', sword());
write('elseif-chest-shield', shield());
write('elseif-chest-sock', sock());
write('elseif-chest-die', die());
