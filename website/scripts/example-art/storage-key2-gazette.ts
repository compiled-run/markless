// A local newspaper's website for the Storage "the key is one name" cookie-banner sample: the window with its masthead rules, the front page and sport page photos with their columns, and the banner.
// Run from website/: node --experimental-strip-types scripts/example-art/storage-key2-gazette.ts
import { PINK, YELLOW, dab, dot, draw, loop, sheet, write } from './kit.ts';
import type { Sheet } from './kit.ts';
import type { P } from '../../components/figures/ink/ink.ts';
import { ellipse, roundRect } from '../../components/figures/ink/desk.ts';
import { GREEN, box, finish } from './computed-chain-kit.ts';
import { browser, part } from './storage-key2-browser.ts';
import { pool } from '../../components/figures/ink/ink.ts';

// The window is 200 x 236: masthead to y 53, the page links to y 68, the headline, then a page's photo and columns from y 110.
const STONE = '#ddd3c2';
const CHEESE = '#f2c75c';
const CREAM = '#fbf6ec';
const NEWS = '#e9e3d3';
const CRUST = '#d9a35f';
const CHIP = '#5a3b24';

function columns(s: Sheet, x: number, y0: number, y1: number, width: number): void {
	for (let y = y0; y <= y1; y += 5.5) draw(s, [[x, y], [x + width * (0.82 + ((y * 7) % 5) / 28), y]], 0.5);
}

function front(s: Sheet, x: number): string {
	const marks = part(s, () => {
		const photo = box(x + 4, 2, x + 118, 82);
		dab(s, photo, '#cfe2ee');
		loop(s, photo, 1.1);
		// The town hall: a pediment, four columns, three steps.
		const roof: P[] = [[x + 22, 30], [x + 61, 12], [x + 100, 30]];
		dab(s, [...roof], STONE);
		loop(s, roof, 1);
		dab(s, box(x + 26, 30, x + 96, 62), STONE);
		for (const cx of [32, 49, 66, 83]) loop(s, box(x + cx, 32, x + cx + 7, 62), 0.8);
		for (const [k, y] of [[0, 62], [1, 67], [2, 72]] as P[]) loop(s, box(x + 22 - k * 4, y, x + 100 + k * 4, y + 5), 0.8);
		// The new councillor on the top step, rosette and all.
		const body = ellipse(x + 64, 55, 9, 6, 18);
		dab(s, body, CREAM);
		loop(s, body, 0.9);
		draw(s, [[x + 70, 52], [x + 73, 44], [x + 72, 38]], 1.6);
		const head = ellipse(x + 73, 37, 3, 2.6, 12);
		dab(s, head, CREAM);
		loop(s, head, 0.8);
		const beak: P[] = [[x + 75.5, 36], [x + 80, 37.5], [x + 75.5, 38.5]];
		dab(s, beak, '#f0a050');
		loop(s, beak, 0.6);
		dot(s, x + 73.5, 36.2, 0.5);
		draw(s, [[x + 62, 61], [x + 61, 63.5]], 0.7);
		draw(s, [[x + 66, 61], [x + 66, 63.5]], 0.7);
		const rosette = ellipse(x + 69, 50, 2.6, 2.6, 10);
		dab(s, rosette, PINK);
		loop(s, rosette, 0.6);
	});
	columns(s, x + 4, 92, 114, 114);
	columns(s, x + 126, 4, 114, 58);
	return marks;
}

function sport(s: Sheet, x: number): string {
	const marks = part(s, () => {
		const photo = box(x + 4, 2, x + 118, 82);
		dab(s, photo, '#cfe2ee');
		loop(s, photo, 1.1);
		// A steep hill, the cheese well ahead of everyone.
		const hill: P[] = [[x + 4.5, 20], [x + 60, 46], [x + 117.5, 74], [x + 117.5, 81.5], [x + 4.5, 81.5]];
		dab(s, hill, GREEN);
		draw(s, hill.slice(0, 3), 1);
		const wheel = ellipse(x + 84, 52, 8, 8, 20);
		dab(s, wheel, CHEESE);
		loop(s, wheel, 1);
		loop(s, ellipse(x + 84, 52, 3, 3, 12), 0.6);
		for (const k of [0, 1, 2]) draw(s, [[x + 66 - k * 5, 40 - k * 3 + 6], [x + 72 - k * 5, 43 - k * 3 + 6]], 0.6);
		// Two runners tumbling after it.
		for (const [rx, ry, tilt] of [[x + 30, 26, 1], [x + 46, 34, -1]] as [number, number, number][]) {
			const shirt = ellipse(rx, ry, 4, 3, 12);
			dab(s, shirt, tilt > 0 ? YELLOW : PINK);
			loop(s, shirt, 0.8);
			loop(s, ellipse(rx + 5 * tilt, ry - 4, 2.2, 2.2, 10), 0.7);
			draw(s, [[rx - 3, ry + 2], [rx - 7, ry + 6 * tilt]], 0.8);
			draw(s, [[rx + 3, ry + 2], [rx + 6, ry + 6]], 0.8);
		}
	});
	columns(s, x + 4, 92, 114, 114);
	columns(s, x + 126, 4, 114, 58);
	return marks;
}

function pages(): string {
	const s = sheet(7201);
	const marks = front(s, 0) + sport(s, 188);
	return finish(s, '0 0 376 120', [], marks);
}

// A chocolate-chip cookie with a bite out of it, centred on (cx, cy): a lumpy edge, chips, baked flecks and crumbs.
function cookie(s: Sheet, cx: number, cy: number, r: number): void {
	const bites: P[] = [[cx + r * 0.72, cy - r * 0.68], [cx + r * 0.98, cy - r * 0.2]];
	const bite = r * 0.46;
	const edge: P[] = Array.from({ length: 60 }, (_, i) => {
		const a = (i / 60) * Math.PI * 2;
		const [dx, dy] = [Math.cos(a), Math.sin(a)];
		let reach = r * (1 + 0.045 * Math.sin(a * 5 + 1) + 0.03 * Math.sin(a * 11));
		// Where the ray from the middle meets a bite, the edge stops there instead.
		for (const [bx, by] of bites) {
			const along = (bx - cx) * dx + (by - cy) * dy;
			const gap = Math.hypot(bx - cx - along * dx, by - cy - along * dy);
			if (along > 0 && gap < bite) reach = Math.min(reach, along - Math.sqrt(bite * bite - gap * gap));
		}
		return [cx + dx * reach, cy + dy * reach] as P;
	});
	dab(s, pool(edge, [cx, cy], 0.9), CRUST);
	loop(s, edge, 1.1);
	const chips: [number, number, number][] = [[-0.45, -0.35, 0.2], [0.1, -0.5, 0.16], [0.35, 0.05, 0.19], [-0.15, 0.1, 0.17], [-0.5, 0.35, 0.15], [0.05, 0.55, 0.18], [0.5, 0.45, 0.13]];
	for (const [fx, fy, size] of chips) {
		const chip: P[] = Array.from({ length: 7 }, (_, i) => {
			const a = (i / 7) * Math.PI * 2 + fx * 3;
			const k = 1 + 0.25 * Math.sin(i * 2.3 + fy * 5);
			return [cx + fx * r + Math.cos(a) * size * r * k, cy + fy * r + Math.sin(a) * size * r * 0.8 * k] as P;
		});
		dab(s, chip, CHIP);
		loop(s, chip, 0.5);
	}
	for (const [fx, fy] of [[-0.2, -0.7], [0.55, -0.25], [-0.7, -0.05], [-0.25, 0.75], [0.3, 0.3]] as P[]) dot(s, cx + fx * r, cy + fy * r, 0.45);
	for (const [fx, fy, size] of [[1.12, -0.72, 1.1], [1.3, -0.38, 0.8], [1.05, 0.22, 0.9], [1.4, -0.05, 0.6]] as [number, number, number][]) {
		const crumb = ellipse(cx + fx * r, cy + fy * r, size, size * 0.8, 7);
		dab(s, crumb, CRUST);
		loop(s, crumb, 0.4);
	}
}

// The notice, 186 x 58 and its shadow: newsprint, a double border, and the cookie it is asking about.
function banner(): string {
	const s = sheet(7301);
	const panel = roundRect(1.5, 1.5, 184.5, 56.5, 2);
	const marks = part(s, () => {
		dab(s, panel, NEWS);
		loop(s, panel, 1.9);
		loop(s, roundRect(4.5, 4.5, 181.5, 53.5, 1.5), 0.6);
		cookie(s, 23, 29, 15);
	});
	return finish(s, '0 0 190 62', [panel], marks, [[[184.5, 5], [188.5, 5], [188.5, 60.5], [5, 60.5], [5, 56.5], [184.5, 56.5]]]);
}

write('storage-gazette-window', browser(7101, 236, [[50, 1.5], [53.5, 0.6], [69, 0.7]]));
write('storage-gazette-pages', pages());
write('storage-gazette-banner', banner());
