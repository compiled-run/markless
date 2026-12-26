// A tiny solar system for Page data "a page loads what its address names": four small odd planets round a sun, the ship that lands on them, the ship's console with its porthole, each planet close up, and what the scan finds living there.
// Run from website/: node --experimental-strip-types scripts/example-art/data3-address-system.ts
import { PINK, YELLOW, arc, dab, dot, draw, loop, shade, sheet, write } from './kit.ts';
import type { Sheet } from './kit.ts';
import type { P } from '../../components/figures/ink/ink.ts';
import { seeded } from '../../components/figures/ink/ink.ts';
import { ellipse, roundRect } from '../../components/figures/ink/desk.ts';
import { RED, finish, onAccent } from './computed-chain-kit.ts';

const RUST = '#e39a6b';
const MOSS = '#9cc77f';
const ICE = '#a9d0ea';
const DUSK = '#b7a6dc';
const CREAM = '#f6f2ea';
const SHELL = '#f4c27a';
const rad = (deg: number) => (deg * Math.PI) / 180;
const out = (cx: number, cy: number, r: number, deg: number): P => [cx + Math.cos(rad(deg)) * r, cy + Math.sin(rad(deg)) * r];

// Where each planet sits on the map (200 x 200), with the angle its feature stands at.
export const WORLDS = {
	kettle: { x: 52, y: 56, r: 22, feature: -50 },
	toadstool: { x: 156, y: 60, r: 19, feature: -125 },
	hoop: { x: 150, y: 152, r: 19, feature: -90 },
	lantern: { x: 48, y: 150, r: 21, feature: -55 },
};
const SUN: P = [100, 100];

type World = (s: Sheet, cx: number, cy: number, r: number, feature: number) => void;

// A rust rock with craters and a volcano that steams like a kettle.
const kettle: World = (s, cx, cy, r, feature) => {
	const body = ellipse(cx, cy, r, r, 48);
	const left = out(cx, cy, r - 1, feature - 22);
	const right = out(cx, cy, r - 1, feature + 22);
	const peak = out(cx, cy, r + r * 0.62, feature);
	const mouthL = out(peak[0], peak[1], r * 0.14, feature - 90);
	const mouthR = out(peak[0], peak[1], r * 0.14, feature + 90);
	const cone: P[] = [left, mouthL, mouthR, right];
	dab(s, body, RUST);
	dab(s, cone, RUST);
	loop(s, body, 1.5);
	draw(s, [left, mouthL], 1.4);
	draw(s, [mouthR, right], 1.4);
	draw(s, [mouthL, mouthR], 1.1);
	dab(s, ellipse(...out(peak[0], peak[1], -r * 0.05, feature), r * 0.12, r * 0.12, 10), RED);
	for (const [deg, far, size] of [[160, 0.45, 0.18], [100, 0.55, 0.12], [215, 0.62, 0.1], [40, 0.4, 0.14]] as const) {
		const [x, y] = out(cx, cy, r * far, deg);
		loop(s, ellipse(x, y, r * size, r * size * 0.7, 14), 0.9);
		shade(s, ellipse(x, y + r * size * 0.15, r * size * 0.8, r * size * 0.45, 10), -0.9, 1.4);
	}
	shade(s, arc(cx, cy, r * 0.92, r * 0.92, 20, 160, 16), -0.9, 2.2);
};

// Steam, three puffs rising off the volcano: ink on the map, pale puffs in the dark porthole.
function steam(s: Sheet, cx: number, cy: number, r: number, feature: number, pale: boolean) {
	const peak = out(cx, cy, r + r * 0.62, feature);
	for (const [k, size] of [[1, 0.16], [1.9, 0.22], [2.9, 0.28]] as const) {
		const [x, y] = out(peak[0], peak[1], r * 0.34 * k, feature - 8 * k);
		const puff = arc(x, y, r * size, r * size * 0.8, 0, 360, 14);
		if (pale) dab(s, puff, CREAM);
		else loop(s, arc(x, y, r * size, r * size * 0.8, 0, 300, 12), 1);
	}
}

// A moss ball with a mushroom bigger than the planet.
const toadstool: World = (s, cx, cy, r, feature) => {
	const body = ellipse(cx, cy, r, r, 48);
	dab(s, body, MOSS);
	loop(s, body, 1.5);
	const rnd = seeded(Math.round(cx * 7 + r));
	for (let k = 0; k < 14; k++) {
		const deg = k * 25.7 + rnd() * 8;
		const [x, y] = out(cx, cy, r * (0.3 + rnd() * 0.55), deg);
		draw(s, [[x - r * 0.06, y + r * 0.04], [x, y - r * 0.06], [x + r * 0.06, y + r * 0.03]], 0.7);
	}
	shade(s, arc(cx, cy, r * 0.9, r * 0.9, 30, 150, 14), -0.9, 2.2);
	// The stem leans out along the feature angle; the cap sits across it.
	const foot = out(cx, cy, r - 1, feature);
	const top = out(cx, cy, r * 1.75, feature);
	const across = feature + 90;
	const stem: P[] = [out(foot[0], foot[1], r * 0.16, across), out(top[0], top[1], r * 0.12, across), out(top[0], top[1], -r * 0.12, across), out(foot[0], foot[1], -r * 0.16, across)];
	dab(s, stem, CREAM);
	loop(s, stem, 1.2);
	const capW = r * 1.25;
	const cap: P[] = [];
	for (let k = 0; k <= 20; k++) {
		const t = (k / 20) * Math.PI;
		const along = Math.cos(t) * capW;
		const up = Math.sin(t) * r * 0.85;
		cap.push(out(...out(top[0], top[1], along, across), up, feature));
	}
	dab(s, cap, RED);
	loop(s, cap, 1.5);
	for (const [along, up, size] of [[-0.6, 0.25, 0.13], [-0.1, 0.55, 0.16], [0.45, 0.3, 0.12], [0.15, 0.15, 0.09], [-0.85, 0.08, 0.08], [0.8, 0.1, 0.08]] as const) {
		const [x, y] = out(...out(top[0], top[1], along * capW, across), up * r, feature);
		dab(s, ellipse(x, y, r * size, r * size * 0.8, 12), CREAM);
		loop(s, ellipse(x, y, r * size, r * size * 0.8, 12), 0.7);
	}
	for (let k = 1; k < 6; k++) {
		const along = (k / 6 - 0.5) * 1.6 * capW;
		draw(s, [out(top[0], top[1], along, across), out(...out(top[0], top[1], along * 0.5, across), -r * 0.08, feature)], 0.5);
	}
};

// An ice ball with a wide ring round its middle; the back of the ring hides behind it.
const hoop: World = (s, cx, cy, r) => {
	const body = ellipse(cx, cy, r, r, 48);
	dab(s, body, ICE);
	loop(s, body, 1.5);
	for (const [dy, w] of [[-0.45, 0.7], [0.5, 0.6]] as const) draw(s, arc(cx, cy + r * dy, r * w, r * 0.12, 200, 340, 10), 0.7);
	shade(s, arc(cx, cy, r * 0.9, r * 0.9, 30, 150, 14), -0.9, 2.2);
	const ring = (scale: number, w: number) => {
		const pts = ellipse(cx, cy + r * 0.08, r * 1.85 * scale, r * 0.42 * scale, 72);
		let run: P[] = [];
		for (const point of [...pts, pts[0]!]) {
			const hidden = point[1] < cy + r * 0.08 && Math.hypot(point[0] - cx, point[1] - cy) < r;
			if (hidden) {
				if (run.length > 1) draw(s, run, w);
				run = [];
			} else run.push(point);
		}
		if (run.length > 1) draw(s, run, w);
	};
	const front: P[] = [...arc(cx, cy + r * 0.08, r * 1.85, r * 0.42, 0, 180, 30), ...arc(cx, cy + r * 0.08, r * 1.45, r * 0.3, 180, 0, 30)];
	dab(s, front, YELLOW);
	for (const side of [-1, 1]) {
		const end = side < 0 ? 180 : 0;
		dab(s, [...arc(cx, cy + r * 0.08, r * 1.85, r * 0.42, end - 12 * side, end + 14 * side, 6), ...arc(cx, cy + r * 0.08, r * 1.45, r * 0.3, end + 14 * side, end - 12 * side, 6)], YELLOW);
	}
	ring(1, 1.3);
	ring(0.78, 0.9);
};

// A dusk planet, half in night, with a lighthouse on top.
const lantern: World = (s, cx, cy, r, feature) => {
	const body = ellipse(cx, cy, r, r, 48);
	dab(s, body, DUSK);
	loop(s, body, 1.5);
	shade(s, [...arc(cx, cy, r * 0.95, r * 0.95, -60, 120, 18), ...arc(cx + r * 0.25, cy, r * 0.6, r * 0.95, 120, -60, 18)], -0.6, 1.6);
	for (const [deg, far] of [[200, 0.5], [150, 0.3], [240, 0.62]] as const) {
		const [x, y] = out(cx, cy, r * far, deg);
		draw(s, [[x - r * 0.05, y], [x + r * 0.05, y]], 0.7);
		draw(s, [[x, y - r * 0.05], [x, y + r * 0.05]], 0.7);
	}
	const across = feature + 90;
	const foot = out(cx, cy, r - 1, feature);
	const neck = out(cx, cy, r * 1.62, feature);
	const tower: P[] = [out(foot[0], foot[1], r * 0.2, across), out(neck[0], neck[1], r * 0.12, across), out(neck[0], neck[1], -r * 0.12, across), out(foot[0], foot[1], -r * 0.2, across)];
	dab(s, tower, CREAM);
	for (const [a, b] of [[0.2, 0.4], [0.6, 0.8]] as const) {
		const pa = out(cx, cy, r - 1 + (r * 0.62 + 1) * a, feature);
		const pb = out(cx, cy, r - 1 + (r * 0.62 + 1) * b, feature);
		const wa = r * (0.2 - 0.08 * a);
		const wb = r * (0.2 - 0.08 * b);
		dab(s, [out(pa[0], pa[1], wa, across), out(pb[0], pb[1], wb, across), out(pb[0], pb[1], -wb, across), out(pa[0], pa[1], -wa, across)], RED);
	}
	loop(s, tower, 1.3);
	const lamp = out(cx, cy, r * 1.78, feature);
	const room: P[] = [out(neck[0], neck[1], r * 0.12, across), out(...out(neck[0], neck[1], r * 0.12, across), r * 0.28, feature), out(...out(neck[0], neck[1], -r * 0.12, across), r * 0.28, feature), out(neck[0], neck[1], -r * 0.12, across)];
	dab(s, room, YELLOW);
	loop(s, room, 1.1);
	const roofTip = out(cx, cy, r * 2.08, feature);
	draw(s, [out(...out(neck[0], neck[1], r * 0.16, across), r * 0.28, feature), roofTip, out(...out(neck[0], neck[1], -r * 0.16, across), r * 0.28, feature)], 1.2);
	// The beam swings off to one side.
	const beam: P[] = [lamp, out(...out(lamp[0], lamp[1], r * 1.3, across), r * 0.25, feature), out(...out(lamp[0], lamp[1], r * 1.3, across), -r * 0.2, feature)];
	dab(s, beam, YELLOW);
	draw(s, [beam[0]!, beam[1]!], 0.6);
	draw(s, [beam[0]!, beam[2]!], 0.6);
};

// Marks on the dark porthole sky, lifted off the sheet in a pale ink.
function pale(s: Sheet, marks: () => void): string {
	const at = s.ink.length;
	marks();
	const out = `<path fill="${CREAM}" d="${s.ink.slice(at)}"/>`;
	s.ink = s.ink.slice(0, at);
	return out;
}

const DRAW: Record<keyof typeof WORLDS, World> = { kettle, toadstool, hoop, lantern };

// The map: stars, the sun, the orbits and the four planets.
function map(): string {
	const s = sheet(31001);
	const near = (x: number, y: number, pad: number) =>
		Math.hypot(x - SUN[0], y - SUN[1]) < 22 + pad ||
		Object.values(WORLDS).some((w) => Math.hypot(x - w.x, y - w.y) < w.r * 2.1 + pad);
	for (const w of Object.values(WORLDS)) {
		const r = Math.hypot(w.x - SUN[0], w.y - SUN[1]);
		for (let deg = 0; deg < 360; deg += 360 / Math.round(r / 2.6)) {
			const [x, y] = out(SUN[0], SUN[1], r, deg);
			if (near(x, y, -6) || x < 3 || x > 197 || y < 3 || y > 197) continue;
			dot(s, x, y, 0.8);
		}
	}
	const rnd = seeded(311);
	for (let k = 0; k < 70; k++) {
		const [x, y] = [4 + rnd() * 192, 4 + rnd() * 192];
		if (near(x, y, 2)) continue;
		if (k % 4 === 0) {
			draw(s, [[x - 2.2, y], [x + 2.2, y]], 0.6);
			draw(s, [[x, y - 2.2], [x, y + 2.2]], 0.6);
		} else dot(s, x, y, 0.5 + rnd() * 0.5);
	}
	let marks = onAccent(s, () => {
		const sun = ellipse(SUN[0], SUN[1], 14, 14, 40);
		dab(s, sun, YELLOW);
		loop(s, sun, 1.5);
		shade(s, arc(SUN[0], SUN[1], 12, 12, 20, 160, 14), -0.9, 2.2);
	});
	for (let k = 0; k < 14; k++) {
		const deg = k * (360 / 14) + 6;
		draw(s, [out(SUN[0], SUN[1], 18, deg), out(SUN[0], SUN[1], 23 + (k % 2) * 3, deg)], 1);
	}
	for (const [id, w] of Object.entries(WORLDS)) marks += onAccent(s, () => DRAW[id as keyof typeof WORLDS](s, w.x, w.y, w.r, w.feature));
	steam(s, WORLDS.kettle.x, WORLDS.kettle.y, WORLDS.kettle.r, WORLDS.kettle.feature, false);
	return finish(s, '0 0 200 200', [], marks);
}

// Each planet's centre height and size up close.
const CLOSE: Record<keyof typeof WORLDS, [number, number]> = { kettle: [110, 40], toadstool: [100, 30], hoop: [88, 40], lantern: [104, 36] };

// Each planet up close in the porthole (120 x 120), its feature standing straight up.
function closeUp(id: keyof typeof WORLDS): string {
	const s = sheet(32001 + id.length);
	const [cy, r] = CLOSE[id];
	if (id === 'kettle') steam(s, 60, cy, r, -90, true);
	const marks = onAccent(s, () => DRAW[id](s, 60, cy, r, -90));
	return finish(s, '0 0 120 120', [], marks);
}

const CRABS = [[29, 83, 1.4], [89, 81, 1.4], [47, 74, 0.95]] as const;

// What lives on each planet, drawn over its close-up.
function life(id: keyof typeof WORLDS): string {
	const s = sheet(33001 + id.length);
	let sky = '';
	const marks = onAccent(s, () => {
		if (id === 'kettle') {
			for (const [x, y, k] of CRABS) crab(s, x, y, k);
		} else if (id === 'toadstool') {
			moth(s, 30, 64, 1.3);
			moth(s, 92, 60, 1.1);
		} else if (id === 'hoop') {
			for (const [x, y, k] of [[24, 104, 1.45], [60, 108, 1.6], [96, 104, 1.45]] as const) penguin(s, x, y, k);
		} else keeper(s, 79, 73, 1.45);
	});
	if (id === 'kettle') sky = pale(s, () => {
		for (const [x, y, k] of CRABS) snore(s, x, y, k);
	});
	if (id === 'lantern') sky = pale(s, () => wave(s, 79, 73, 1.45));
	return finish(s, '0 0 120 120', [], marks + sky);
}

// A rock crab asleep, a little Z above it.
function crab(s: Sheet, x: number, y: number, k: number) {
	const shell = [...arc(x, y, 9 * k, 7 * k, 180, 360, 14), [x + 9 * k, y + 1] as P, [x - 9 * k, y + 1] as P];
	dab(s, shell, SHELL);
	loop(s, shell, 1.2);
	for (const side of [-1, 1]) {
		draw(s, [[x + side * 7 * k, y], [x + side * 11 * k, y + 3 * k], [x + side * 12 * k, y + 5 * k]], 0.9);
		loop(s, ellipse(x + side * 12 * k, y - 2 * k, 3 * k, 2.4 * k, 10), 0.9);
		draw(s, [[x + side * 3 * k, y - 6 * k], [x + side * 4 * k, y - 10 * k]], 0.8);
		draw(s, [[x + side * 2.8 * k, y - 10.5 * k], [x + side * 5.2 * k, y - 10.5 * k]], 0.9);
	}
}

const snore = (s: Sheet, x: number, y: number, k: number) =>
	draw(s, [[x + 9 * k, y - 17 * k], [x + 14 * k, y - 17 * k], [x + 9 * k, y - 12 * k], [x + 14 * k, y - 12 * k]], 1.1);

const wave = (s: Sheet, x: number, y: number, k: number) => {
	for (const d of [-1, 0, 1]) draw(s, [[x + (12 + d * 1.5) * k, y - (26 + Math.abs(d)) * k], [x + (15 + d * 2.5) * k, y - (29 + Math.abs(d)) * k]], 1);
};

// A moth as big as a kite, wings open.
function moth(s: Sheet, x: number, y: number, k: number) {
	for (const side of [-1, 1]) {
		const upper: P[] = [[x, y - 2 * k], [x + side * 12 * k, y - 12 * k], [x + side * 20 * k, y - 8 * k], [x + side * 16 * k, y + 2 * k], [x, y + 1 * k]];
		const lower: P[] = [[x, y + 1 * k], [x + side * 13 * k, y + 4 * k], [x + side * 10 * k, y + 13 * k], [x + side * 2 * k, y + 8 * k]];
		dab(s, upper, CREAM);
		dab(s, lower, CREAM);
		loop(s, upper, 1);
		loop(s, lower, 1);
		dab(s, ellipse(x + side * 12 * k, y - 5 * k, 3 * k, 3 * k, 10), PINK);
		loop(s, ellipse(x + side * 12 * k, y - 5 * k, 3 * k, 3 * k, 10), 0.7);
		draw(s, [[x, y - 5 * k], [x + side * 3 * k, y - 11 * k], [x + side * 6 * k, y - 12 * k]], 0.7);
	}
	const body = ellipse(x, y + 2 * k, 2.4 * k, 8 * k, 12);
	dab(s, body, SHELL);
	loop(s, body, 1);
}

// A penguin on the ring, belly white, flippers out for balance.
function penguin(s: Sheet, x: number, y: number, k: number) {
	const body = ellipse(x, y - 9 * k, 6 * k, 9 * k, 20);
	dab(s, body, '#7b88a6');
	dab(s, ellipse(x, y - 7.5 * k, 3.8 * k, 6.5 * k, 16), CREAM);
	loop(s, body, 1.1);
	loop(s, ellipse(x, y - 7.5 * k, 3.8 * k, 6.5 * k, 16), 0.7);
	for (const side of [-1, 1]) {
		draw(s, [[x + side * 5.5 * k, y - 12 * k], [x + side * 10 * k, y - 8 * k]], 1.2);
		dab(s, ellipse(x + side * 2.5 * k, y, 2.4 * k, 1.2 * k, 8), YELLOW);
		dot(s, x + side * 2 * k, y - 15 * k, 0.8 * k);
	}
	dab(s, [[x - 1.6 * k, y - 13 * k], [x + 1.6 * k, y - 13 * k], [x, y - 10.5 * k]], YELLOW);
}

// The lighthouse keeper at the door, waving.
function keeper(s: Sheet, x: number, y: number, k: number) {
	const at = (pts: [number, number][]): P[] => pts.map(([dx, dy]) => [x + dx * k, y + dy * k]);
	const coat = at([[-5, -12], [5, -12], [6, 0], [-6, 0]]);
	dab(s, coat, '#7fb0d8');
	loop(s, coat, 1.1);
	const head = ellipse(x, y - 17 * k, 4.2 * k, 4.6 * k, 16);
	dab(s, head, CREAM);
	loop(s, head, 1.1);
	draw(s, at([[-5, -20.5], [5, -20.5]]), 1.4);
	dab(s, at([[-4, -21], [4, -21], [3, -24], [-3, -24]]), RED);
	dot(s, x - 1.5 * k, y - 17 * k, 0.7);
	dot(s, x + 1.5 * k, y - 17 * k, 0.7);
	draw(s, arc(x, y - 15.5 * k, 1.8 * k, 1 * k, 20, 160, 6), 0.7);
	draw(s, at([[5, -10], [10, -18], [9, -23]]), 1.1);
	draw(s, at([[-5, -10], [-8, -4]]), 1.1);
}

// The ship, 40 x 56, standing on its legs; the flame is its own drawing below it.
function ship(): string {
	const s = sheet(34001);
	const marks = onAccent(s, () => {
		const body: P[] = [...arc(20, 22, 9, 15, 180, 360, 14), [29, 40], [27, 44], [13, 44], [11, 40]];
		dab(s, body, CREAM);
		loop(s, body, 1.4);
		const nose: P[] = [...arc(20, 22, 9, 15, 205, 335, 12), [28, 15], [12, 15]];
		dab(s, nose, PINK);
		draw(s, arc(20, 16, 8.5, 2, 10, 170, 8), 0.9);
		const glass = ellipse(20, 27, 4.4, 4.4, 16);
		dab(s, glass, '#a9d0ea');
		loop(s, glass, 1.1);
		draw(s, arc(19, 26, 2.4, 2.4, 200, 260, 4), 0.7);
		for (const side of [-1, 1]) {
			const fin: P[] = [[20 + side * 9, 32], [20 + side * 16, 42], [20 + side * 15, 47], [20 + side * 8, 43]];
			dab(s, fin, PINK);
			loop(s, fin, 1.2);
			draw(s, [[20 + side * 5, 44], [20 + side * 9, 54]], 1.2);
			draw(s, [[20 + side * 7, 54], [20 + side * 11.5, 54]], 1.3);
		}
		dab(s, roundRect(15, 43, 25, 47, 1), '#8b8f99');
		loop(s, roundRect(15, 43, 25, 47, 1), 1);
		shade(s, [[24, 12], [28, 24], [28, 40], [25, 43], [25, 20]], -0.9, 1.6);
	});
	return finish(s, '0 0 40 56', [], marks);
}

function flame(): string {
	const s = sheet(34501);
	const marks = onAccent(s, () => {
		const outer: P[] = [[11, 0], [29, 0], [26, 10], [22, 18], [20, 28], [17, 18], [13, 9]];
		const inner: P[] = [[15, 0], [25, 0], [23, 8], [20, 17], [17, 8]];
		dab(s, outer, RED);
		dab(s, inner, YELLOW);
		loop(s, outer, 1);
	});
	return finish(s, '0 0 40 30', [], marks);
}

// The ship's console, 200 x 100: a panel, a big brass porthole on the left, the readout on the right.
const EYE: P = [50, 50];
function console(): string {
	const s = sheet(35001);
	const panel = roundRect(3, 4, 197, 96, 10);
	const glass = ellipse(EYE[0], EYE[1], 40, 40, 64);
	const stars: P[][] = [];
	const rnd = seeded(351);
	for (let k = 0; k < 22; k++) {
		const a = rnd() * Math.PI * 2;
		const d = Math.sqrt(rnd()) * 36;
		const size = 0.6 + rnd() * 0.5;
		stars.push(ellipse(EYE[0] + Math.cos(a) * d, EYE[1] + Math.sin(a) * d, size, size, 6));
	}
	loop(s, panel, 1.6);
	loop(s, roundRect(102, 14, 190, 86, 6), 1);
	for (const [x, y] of [[12, 12], [188, 12], [12, 88], [188, 88]] as P[]) loop(s, ellipse(x, y, 1.8, 1.8, 8), 0.8);
	let marks = onAccent(s, () => {
		const rim = ellipse(EYE[0], EYE[1], 46, 46, 72);
		dab(s, rim, YELLOW);
		loop(s, rim, 1.7);
		for (let k = 0; k < 10; k++) {
			const [x, y] = out(EYE[0], EYE[1], 43, k * 36 + 18);
			loop(s, ellipse(x, y, 1.5, 1.5, 8), 0.8);
		}
	});
	const pathOfPts = (pts: P[]) => `M${pts.map(([x, y]) => `${x.toFixed(1)} ${y.toFixed(1)}`).join('L')}Z`;
	marks += `<path fill="#252c3f" d="${pathOfPts(glass)}"/>`;
	marks += stars.map((star) => `<path fill="${CREAM}" d="${pathOfPts(star)}"/>`).join('');
	marks += onAccent(s, () => loop(s, glass, 1.2));
	return finish(s, '0 0 200 100', [panel], marks);
}

write('data3-sys-map', map());
write('data3-sys-ship', ship());
write('data3-sys-flame', flame());
write('data3-sys-console', console());
// One frame per planet, in the order the CSS counts them, and an empty fifth for a planet that isn't there.
const ORDER = Object.keys(WORLDS) as (keyof typeof WORLDS)[];
const strip = (frames: string[]) =>
	'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 600 120">' +
	frames.map((frame, k) => frame.replace('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 120 120">', `<svg x="${k * 120}" y="0" width="120" height="120" viewBox="0 0 120 120">`)).join('') +
	'</svg>';
write('data3-sys-near', strip(ORDER.map(closeUp)));
write('data3-sys-life', strip(ORDER.map(life)));
