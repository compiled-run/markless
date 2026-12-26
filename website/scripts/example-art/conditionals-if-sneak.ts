// The guard and the cloak, for the Conditionals "@if / @else" variants: a castle courtyard at night, the guard who spots you, the same guard whistling while you pass in the cloak, and the cloak on its peg.
import { RED, box, finish, onAccent } from './computed-chain-kit.ts';
import { PINK, YELLOW, arc, dab, dot, draw, loop, shade, sheet, write } from './kit.ts';
import type { Sheet } from './kit.ts';
import type { P } from '../../components/figures/ink/ink.ts';
import { ellipse } from '../../components/figures/ink/desk.ts';
import { adventurer } from './conditionals-if-kit.ts';

// The scene is 240 x 170, ground at y 150; the hero creeps at x 78, the guard stands at x 182.
const GROUND = 150;
const VIEW = '0 0 240 170';
const HERO = 78;
const GUARD = 182;

// The castle wall with its battlements, a gate arch, the moon and a few stars.
function court(): string {
	const s = sheet(7101);
	draw(s, [[0, GROUND], [240, GROUND + 0.5]], 1.8);
	shade(s, box(0, GROUND + 1.5, 240, 170), 0.6, 4);
	const top = 58;
	const merlons: P[] = [[0, top]];
	for (let x = 0; x < 240; x += 24) merlons.push([x, top - 12], [x + 12, top - 12], [x + 12, top], [x + 24, top]);
	draw(s, merlons, 1.6);
	for (let y = top + 16; y < GROUND; y += 16) {
		draw(s, [[0, y], [240, y + 0.4]], 0.8);
		for (let x = (y / 16) % 2 ? 10 : 26; x < 236; x += 32) draw(s, [[x, y], [x, y + 16]], 0.7);
	}
	const arch: P[] = [[112, GROUND], [112, 104], ...arc(130, 104, 18, 18, 180, 360, 12), [148, GROUND]];
	draw(s, arch, 1.5);
	for (const [x, y] of [[20, 90], [200, 74], [60, 122]] as P[]) shade(s, box(x, y, x + 20, y + 14), -0.9, 2.4);
	const moon: P[] = [...arc(36, 24, 12, 12, 60, 300, 16), ...arc(42, 22, 9, 11, 255, 115, 12)];
	dab(s, moon, YELLOW);
	const marks = onAccent(s, () => loop(s, moon, 1.3));
	for (const [x, y] of [[90, 14], [150, 30], [206, 12], [120, 40]] as P[]) {
		draw(s, [[x - 2.5, y], [x + 2.5, y]], 0.8);
		draw(s, [[x, y - 2.5], [x, y + 2.5]], 0.8);
	}
	return finish(s, VIEW, [], marks, [arch]);
}

// The guard: a helmet, a red tabard, a spear and a lantern; alert points the spear and shouts.
function guard(s: Sheet, alert: boolean, paper: P[][]): string {
	const x = GUARD;
	const dir = alert ? -1 : 1;
	const X = (dx: number) => x + dir * dx;
	const tabard: P[] = [[X(-9), 112], [X(9), 112], [X(11), 132], [X(-11), 132]];
	dab(s, tabard, RED);
	let marks = onAccent(s, () => {
		loop(s, tabard, 1.4);
		draw(s, [[X(0), 114], [X(0), 130]], 0.9);
		shade(s, [[X(3), 113], [X(9), 113], [X(11), 131], [X(4), 131]], -0.9, 2);
	});
	for (const dx of [-5, 5]) draw(s, [[X(dx), 132], [X(dx * 1.3), GROUND], [X(dx * 1.3 + 4), GROUND]], 1.6);
	const face = ellipse(X(1), 98, 9, 10, 18);
	paper.push(face);
	loop(s, face, 1.6);
	// The helmet: a dome with a brim and a nose guard.
	const helm: P[] = [...arc(X(1), 96, 11, 12, 180, 360, 14)];
	draw(s, helm, 1.8);
	shade(s, helm.concat([[X(-10), 92], [X(12), 92]]), 0.4, 2);
	draw(s, [[X(-12), 92], [X(14), 92]], 1.6);
	if (alert) {
		draw(s, [[X(-6), 96], [X(-1), 98]], 1.6);
		draw(s, [[X(4), 98], [X(8), 96]], 1.6);
		dot(s, X(-3), 100, 1.4);
		dot(s, X(6), 100, 1.4);
		loop(s, ellipse(X(2), 105, 3, 2.6, 10), 1.2);
		// Spear levelled at you.
		draw(s, [[X(-4), 118], [X(-16), 116]], 1.5);
		draw(s, [[X(14), 118], [X(-46), 112]], 2);
		const tip: P[] = [[X(-46), 109], [X(-56), 111.5], [X(-46), 115]];
		loop(s, tip, 1.3);
		// The alarm over his head.
		const bang: P[] = [[X(-4.5), 48], [X(4.5), 48], [X(2), 69], [X(-2), 69]];
		dab(s, bang, YELLOW);
		marks += onAccent(s, () => {
			loop(s, bang, 1.4);
			loop(s, ellipse(X(0), 75, 2.8, 2.8, 10), 1.3);
		});
		for (const [dx, dy] of [[-11, 52], [11, 52], [-12, 64], [12, 64]] as P[]) draw(s, [[X(dx), dy], [X(dx * 1.5), dy - (dy < 60 ? 4 : -2)]], 1.1);
	} else {
		draw(s, arc(X(-3), 100, 2.4, 1.4, 200, 340, 6), 1.2);
		draw(s, arc(X(6), 100, 2.4, 1.4, 200, 340, 6), 1.2);
		loop(s, ellipse(X(8), 104, 1.8, 1.8, 8), 1.1);
		// Spear upright, and a tune.
		draw(s, [[X(-10), 118], [X(-15), 124]], 1.5);
		draw(s, [[X(-15), GROUND - 2], [X(-15), 66]], 2);
		loop(s, [[X(-18), 66], [X(-15), 56], [X(-12), 66]], 1.3);
		for (const [nx, ny] of [[24, 84], [32, 74]] as P[]) {
			dot(s, X(nx), ny, 2.2);
			draw(s, [[X(nx + 2), ny], [X(nx + 2), ny - 10], [X(nx + 6), ny - 7]], 1.1);
		}
	}
	// The lantern in his other hand.
	const lx = X(alert ? 16 : 16);
	draw(s, [[X(8), 116], [lx, 126]], 1.4);
	const glass: P[] = [[lx - 5, 128], [lx + 5, 128], [lx + 4, 142], [lx - 4, 142]];
	dab(s, glass, YELLOW);
	marks += onAccent(s, () => loop(s, glass, 1.2));
	draw(s, arc(lx, 128, 4, 3, 180, 360, 8), 1.1);
	return marks;
}

function seen(): string {
	const s = sheet(7201);
	const paper: P[][] = [];
	let marks = guard(s, true, paper);
	marks += adventurer(s, { kind: 'hero', x: HERO, foot: GROUND, dir: 1, pose: 'walk', size: 1.3, paper });
	draw(s, [[HERO - 10, 88], [HERO - 6, 92]], 1);
	draw(s, [[HERO + 12, 88], [HERO + 8, 92]], 1);
	return finish(s, VIEW, paper, marks);
}

// Unseen: where you are, only the cloak's shimmer and your footprints; the guard looks the other way.
function unseen(): string {
	const s = sheet(7301);
	const paper: P[][] = [];
	const marks = guard(s, false, paper);
	const cloak: P[] = [[HERO - 4, 92], [HERO + 4, 80], [HERO + 12, 94], [HERO + 16, 120], [HERO + 20, GROUND - 2], [HERO - 16, GROUND - 2], [HERO - 12, 120]];
	for (let i = 0; i < cloak.length; i++) {
		const a = cloak[i]!;
		const b = cloak[(i + 1) % cloak.length]!;
		for (const t of [0.05, 0.4, 0.75]) draw(s, [[a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t], [a[0] + (b[0] - a[0]) * (t + 0.2), a[1] + (b[1] - a[1]) * (t + 0.2)]], 1.6);
	}
	for (const [x, y] of [[HERO - 22, 100], [HERO + 24, 108], [HERO + 2, 128], [HERO - 10, 74], [HERO + 18, 82]] as P[]) {
		draw(s, [[x - 4.5, y], [x + 4.5, y]], 1.1);
		draw(s, [[x, y - 4.5], [x, y + 4.5]], 1.1);
	}
	for (const [x, dy] of [[HERO - 30, 0], [HERO - 44, 4], [HERO - 58, 0]] as P[]) loop(s, ellipse(x, GROUND - 4 + dy * 0.5, 4, 2, 10), 1.1);
	return finish(s, VIEW, paper, marks);
}

// The cloak on its peg, 48 x 48, and the empty peg.
function peg(withCloak: boolean): string {
	const s = sheet(withCloak ? 7401 : 7431);
	draw(s, [[6, 6], [42, 6.4]], 1.6);
	loop(s, [[22, 6], [26, 6], [25, 12], [23, 12]], 1.1);
	if (!withCloak) return finish(s, '0 0 48 48', []);
	const cloak: P[] = [[24, 10], [32, 16], [36, 30], [42, 46], [6, 46], [12, 30], [16, 16]];
	const hood: P[] = [[17, 15], [24, 9], [31, 15], [28, 22], [20, 22]];
	dab(s, cloak, PINK);
	const marks = onAccent(s, () => {
		loop(s, cloak, 1.4);
		loop(s, hood, 1.1);
		for (const x of [18, 24, 30]) draw(s, [[x, 24], [x + (x - 24) * 0.5, 44]], 0.7);
		for (const [x, y] of [[14, 38], [32, 34], [24, 30]] as P[]) {
			draw(s, [[x - 2, y], [x + 2, y]], 0.8);
			draw(s, [[x, y - 2], [x, y + 2]], 0.8);
		}
	});
	return finish(s, '0 0 48 48', [], marks);
}

write('if-sneak-court', court());
write('if-sneak-seen', seen());
write('if-sneak-unseen', unseen());
write('if-sneak-cloak', peg(true));
write('if-sneak-peg', peg(false));
