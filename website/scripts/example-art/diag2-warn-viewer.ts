// The slide viewer for Diagnostics "a warning names a real bug": a stereo viewer seen from the eyes' side, its reel in the top slot, a lever on its right, and six slides shown through both eyepieces.
// Run from website/: node --experimental-strip-types scripts/example-art/diag2-warn-viewer.ts
import { arc, dab, dot, draw, loop, shade, sheet, write, YELLOW } from './kit.ts';
import type { Sheet } from './kit.ts';
import type { P } from '../../components/figures/ink/ink.ts';
import { ellipse, roundRect } from '../../components/figures/ink/desk.ts';
import { BLUE, finish, onAccent, RED } from './computed-chain-kit.ts';

const BODY = '#f0a868';
const LEVER = '#e0864a';
const REEL = '#fbf6ea';
const SKY = '#cfe3f2';
const SEA = BLUE;
const SAND = '#ecd49a';
const GREY = '#b9b4aa';

// The scene is 240 x 140. The eyepieces sit at (66, 78) and (148, 78); the reel turns about (107, 64).
const LENS: readonly P[] = [[66, 78], [148, 78]];
const R = 28;
// Slides are drawn for a 24-unit window and scaled up to the eyepiece.
const DRAWN = 24;
const REEL_C: P = [107, 64];
const REEL_R = 40;
// The lever's box in scene units; its pivot is 8 units in from the box's left and bottom.
export const LEVER_BOX = [182, 16, 36, 54] as const;

// The body seen from the eyes' side: a wide rounded face with a raised ring round each eyepiece and a slot on top for the reel.
function body(): string {
	const s = sheet(8101);
	const face = roundRect(18, 40, 196, 116, 28, 8);
	const marks = onAccent(s, () => {
		dab(s, face, BODY);
		loop(s, face, 1.8);
		for (const [x, y] of LENS) {
			const ring = ellipse(x, y, R + 6, R + 6, 40);
			dab(s, ring, '#e58f4d');
			loop(s, ring, 1.5);
			loop(s, ellipse(x, y, R + 1, R + 1, 36), 1.2);
		}
		draw(s, [[70, 41.5], [144, 41.5]], 2.2);
		shade(s, [...arc(107, 80, 86, 34, 20, 160, 16), ...arc(107, 116, 86, 2, 160, 20, 8)], -0.9, 2.4);
		draw(s, [[26, 62], [28, 98]], 0.8);
	});
	const holes = LENS.map(([x, y]) => ellipse(x, y, R + 1, R + 1, 36));
	return finish(s, '0 0 240 140', [], marks, holes);
}

// The reel: a white card disc with twelve picture windows; only its top shows above the body's slot.
function reel(): string {
	const s = sheet(8131);
	const [cx, cy] = REEL_C;
	const disc = ellipse(cx, cy, REEL_R, REEL_R, 60);
	const marks = onAccent(s, () => {
		dab(s, disc, REEL);
		loop(s, disc, 1.5);
		loop(s, ellipse(cx, cy, 8, 8, 16), 1.2);
		for (let k = 0; k < 12; k++) {
			const a = (k / 12) * Math.PI * 2;
			const [x, y] = [cx + Math.cos(a) * (REEL_R - 7), cy + Math.sin(a) * (REEL_R - 7)];
			const [ux, uy] = [Math.cos(a), Math.sin(a)];
			const [vx, vy] = [-uy, ux];
			const window: P[] = [
				[x - ux * 4 - vx * 5, y - uy * 4 - vy * 5],
				[x + ux * 4 - vx * 5, y + uy * 4 - vy * 5],
				[x + ux * 4 + vx * 5, y + uy * 4 + vy * 5],
				[x - ux * 4 + vx * 5, y - uy * 4 + vy * 5],
			];
			dab(s, window, k % 2 ? SKY : '#f3c7a5');
			loop(s, window, 1);
		}
	});
	const box = `${cx - REEL_R - 2} ${cy - REEL_R - 2} ${REEL_R * 2 + 4} ${REEL_R * 2 + 4}`;
	return finish(s, box, [disc], marks);
}

// The lever, upright at rest: a flat plastic arm from its pivot up to a ribbed paddle for the thumb.
function lever(): string {
	const s = sheet(8161);
	const [bx, by, , bh] = LEVER_BOX;
	const pivot: P = [bx + 8, by + bh - 8];
	const grip: P = [bx + 26, by + 12];
	const [dx, dy] = [grip[0] - pivot[0], grip[1] - pivot[1]];
	const n = Math.hypot(dx, dy);
	const [ux, uy] = [dx / n, dy / n];
	const [px, py] = [-uy, ux];
	const at = (along: number, across: number): P => [pivot[0] + ux * along + px * across, pivot[1] + uy * along + py * across];
	const arm: P[] = [at(-4, 3.5), at(n - 6, 3.5), at(n - 6, -3.5), at(-4, -3.5)];
	const paddle: P[] = Array.from({ length: 28 }, (_, i) => {
		const a = (i / 28) * Math.PI * 2;
		return at(n + Math.sin(a) * 9, Math.cos(a) * 7);
	});
	const cap = ellipse(pivot[0], pivot[1], 4.5, 4.5, 18);
	const marks = onAccent(s, () => {
		dab(s, arm, LEVER);
		loop(s, arm, 1.5);
		dab(s, paddle, LEVER);
		loop(s, paddle, 1.6);
		for (const along of [-4, 0, 4]) draw(s, [at(n + along, -4.5), at(n + along, 4.5)], 1);
		shade(s, [at(-3, -3.5), at(n - 6, -3.5), at(n - 6, -1), at(-3, -1)], -0.9, 1.6);
		dab(s, cap, '#fbf6ea');
		loop(s, cap, 1.3);
		dot(s, pivot[0], pivot[1], 1.1);
	});
	return finish(s, LEVER_BOX.join(' '), [arm, paddle], marks);
}

type Scene = (s: Sheet, cx: number, cy: number) => void;

const sky = (s: Sheet, cx: number, cy: number, colour = SKY) => dab(s, ellipse(cx, cy, DRAWN + 3, DRAWN + 3, 32), colour);
const ground = (s: Sheet, cx: number, cy: number, y: number, colour: string) => {
	const band: P[] = [[cx - DRAWN - 3, y], [cx + DRAWN + 3, y], [cx + DRAWN + 3, cy + DRAWN + 3], [cx - DRAWN - 3, cy + DRAWN + 3]];
	dab(s, band, colour);
	draw(s, [[cx - DRAWN - 2, y], [cx + DRAWN + 2, y]], 1.1);
};

const volcano: Scene = (s, cx, cy) => {
	sky(s, cx, cy);
	for (const [x, y, r] of [[cx + 1, cy - 11, 6], [cx + 6, cy - 17, 7], [cx + 13, cy - 22, 7]] as const) {
		dab(s, ellipse(x, y, r, r * 0.85, 16), '#dcd7cf');
		loop(s, ellipse(x, y, r, r * 0.85, 16), 0.9);
	}
	const cone: P[] = [[cx - 27, cy + 26], [cx - 6, cy - 6], [cx + 6, cy - 6], [cx + 27, cy + 26]];
	dab(s, cone, '#a98a6a');
	const lava: P[] = [[cx - 6, cy - 6], [cx + 6, cy - 6], [cx + 4, cy + 2], [cx + 7, cy + 14], [cx + 2, cy + 10], [cx - 1, cy + 18], [cx - 3, cy + 6], [cx - 8, cy + 12], [cx - 5, cy + 1]];
	dab(s, lava, RED);
	loop(s, lava, 1);
	loop(s, cone, 1.5);
	shade(s, [[cx + 8, cy - 4], [cx + 27, cy + 26], [cx + 12, cy + 26]], -0.9, 2);
};

const lighthouse: Scene = (s, cx, cy) => {
	sky(s, cx, cy);
	ground(s, cx, cy, cy + 12, SEA);
	for (const x of [cx - 20, cx + 12]) draw(s, [[x, cy + 17], [x + 5, cy + 16]], 0.9);
	const rock: P[] = [[cx - 16, cy + 26], [cx - 12, cy + 9], [cx + 4, cy + 6], [cx + 12, cy + 26]];
	dab(s, rock, GREY);
	loop(s, rock, 1.3);
	const tower: P[] = [[cx - 6, cy + 8], [cx - 4, cy - 12], [cx + 2, cy - 12], [cx + 4, cy + 8]];
	dab(s, tower, '#fbf6ea');
	for (const y of [cy - 6, cy + 3]) dab(s, [[cx - 5, y], [cx + 3, y], [cx + 3.5, y + 3], [cx - 5.5, y + 3]], RED);
	loop(s, tower, 1.3);
	const lamp: P[] = [[cx - 4, cy - 12], [cx - 4, cy - 18], [cx + 2, cy - 18], [cx + 2, cy - 12]];
	dab(s, lamp, YELLOW);
	loop(s, lamp, 1.1);
	draw(s, [[cx - 6, cy - 19], [cx - 1, cy - 23], [cx + 4, cy - 19]], 1.2);
	dab(s, [[cx + 2, cy - 17], [cx + 26, cy - 24], [cx + 26, cy - 10], [cx + 2, cy - 13]], '#fff1b0');
};

const whale: Scene = (s, cx, cy) => {
	sky(s, cx, cy);
	ground(s, cx, cy, cy + 6, SEA);
	const tail: P[] = [
		[cx - 3, cy + 10], [cx - 2, cy - 2], [cx - 16, cy - 12], [cx - 6, cy - 10], [cx + 1, cy - 6],
		[cx + 8, cy - 10], [cx + 18, cy - 12], [cx + 4, cy - 2], [cx + 4, cy + 10],
	];
	dab(s, tail, '#6f8fa8');
	loop(s, tail, 1.4);
	shade(s, [[cx + 1, cy - 6], [cx + 8, cy - 10], [cx + 4, cy - 2], [cx + 4, cy + 8]], -0.9, 1.8);
	for (const [x, y] of [[cx - 10, cy + 3], [cx + 12, cy + 2], [cx - 14, cy - 1], [cx + 16, cy - 3]] as const) dot(s, x, y, 1.1);
	for (const x of [cx - 18, cx + 9]) draw(s, [[x, cy + 14], [x + 7, cy + 13]], 0.9);
	draw(s, [[cx - 8, cy + 7], [cx + 10, cy + 7]], 1);
};

const balloon: Scene = (s, cx, cy) => {
	sky(s, cx, cy);
	const cloud = [...arc(cx - 13, cy + 12, 7, 5, 180, 360, 8), ...arc(cx - 5, cy + 11, 6, 6, 200, 360, 8), [cx + 1, cy + 14], [cx - 20, cy + 14]] as P[];
	dab(s, cloud, '#fbf6ea');
	loop(s, cloud, 1);
	const envelope = [...arc(cx + 2, cy - 7, 14, 15, 150, 390, 28), [cx + 6, cy + 9], [cx - 2, cy + 9]] as P[];
	dab(s, envelope, '#f7a8c4');
	loop(s, envelope, 1.5);
	for (const dx of [-5, 9]) draw(s, [[cx + 2 + dx * 0.55, cy - 21], [cx + 2 + dx, cy - 8], [cx + 2 + dx * 0.4, cy + 9]], 1);
	draw(s, [[cx + 2, cy - 22], [cx + 2, cy + 9]], 1);
	draw(s, [[cx - 2, cy + 9], [cx - 1, cy + 14]], 0.9);
	draw(s, [[cx + 6, cy + 9], [cx + 5, cy + 14]], 0.9);
	const basket: P[] = [[cx - 2, cy + 14], [cx + 6, cy + 14], [cx + 5, cy + 19], [cx - 1, cy + 19]];
	dab(s, basket, '#c9a26e');
	loop(s, basket, 1.1);
};

const planet: Scene = (s, cx, cy) => {
	sky(s, cx, cy, '#c9b8de');
	for (const [x, y] of [[cx - 16, cy - 12], [cx + 15, cy - 15], [cx - 12, cy + 16], [cx + 17, cy + 12], [cx + 2, cy - 20]] as const) dot(s, x, y, 0.9);
	const band = (from: number, to: number): P[] => [...arc(cx, cy + 1, 21, 6, from, to, 16), ...arc(cx, cy + 1, 15, 3.5, to, from, 12)];
	dab(s, band(180, 360), '#e6c36a');
	draw(s, arc(cx, cy + 1, 21, 6, 180, 360, 16), 1.1);
	const ball = ellipse(cx, cy, 11, 11, 30);
	dab(s, ball, YELLOW);
	loop(s, ball, 1.4);
	shade(s, [...arc(cx, cy, 11, 11, -70, 70, 10), ...arc(cx, cy, 5, 11, 70, -70, 10)], -0.9, 1.7);
	dab(s, band(0, 180), '#e6c36a');
	loop(s, band(0, 180), 1.1);
};

const pyramids: Scene = (s, cx, cy) => {
	sky(s, cx, cy);
	ground(s, cx, cy, cy + 12, SAND);
	const sun = ellipse(cx + 13, cy - 13, 5, 5, 18);
	dab(s, sun, YELLOW);
	loop(s, sun, 1.1);
	const big: P[] = [[cx - 20, cy + 12], [cx - 4, cy - 10], [cx + 12, cy + 12]];
	const small: P[] = [[cx + 6, cy + 12], [cx + 15, cy], [cx + 24, cy + 12]];
	for (const p of [small, big]) {
		dab(s, p, '#e3c07a');
		loop(s, p, 1.3);
	}
	shade(s, [[cx - 4, cy - 10], [cx + 12, cy + 12], [cx + 1, cy + 12]], -0.9, 1.8);
	draw(s, [[cx - 14, cy + 4], [cx + 6, cy + 4]], 0.7);
	draw(s, [[cx - 9, cy - 3], [cx + 1, cy - 3]], 0.7);
	draw(s, [[cx - 22, cy + 18], [cx - 10, cy + 17]], 0.8);
};

// One slide: the same picture through both eyepieces, each clipped to its round window.
function slide(seed: number, scene: Scene): string {
	const s = sheet(seed);
	const [[x0, y0], [x1]] = LENS;
	const marks = onAccent(s, () => scene(s, x0, y0));
	const k = R / DRAWN;
	const clip = `<clipPath id="eye"><circle cx="${x0}" cy="${y0}" r="${DRAWN + 0.5}"/></clipPath>`;
	const scaled = `<g transform="translate(${x0} ${y0}) scale(${k}) translate(${-x0} ${-y0})"><g clip-path="url(#eye)">${s.wash}${marks}</g></g>`;
	const picture = `<g id="eye-left">${scaled}</g><use href="#eye-left" x="${x1 - x0}"/>`;
	s.wash = '';
	return finish(s, '0 0 240 140', []).replace('</svg>', `${clip}${picture}</svg>`);
}

write('diag2-viewer-body', body());
write('diag2-viewer-reel', reel());
write('diag2-viewer-lever', lever());
const scenes: Record<string, Scene> = { volcano, lighthouse, whale, balloon, planet, pyramids };
Object.entries(scenes).forEach(([name, scene], i) => write(`diag2-viewer-${name}`, slide(8201 + i * 17, scene)));
