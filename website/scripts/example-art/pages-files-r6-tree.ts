// The pages folder for "Add a page by adding a file": tree icons, indent guides, the browser window, the pencil arrows, and the pictures on the shop's pages.
// Run from website/: node --experimental-strip-types scripts/example-art/pages-files-r6-tree.ts
import { line, outline } from '../../components/figures/ink/ink.ts';
import { PINK, YELLOW, arc, box, dab, dot, ellipse, finish, part, roundRect, sheet } from './pages-run-kit.ts';
import type { P, Sheet } from './pages-run-kit.ts';
import { shade } from './kit.ts';
import { save } from './pages-round3-save.ts';

const MANILA = '#f2d38a';
const FELT = '#8a7fb8';
const LEATHER = '#b98a5b';
const CREAM = '#fbf3e2';

const ink = (s: Sheet, points: P[], w: number, over = 0.3) => void (s.ink += line(points, { w, seed: s.seed++, over }));
const ring = (s: Sheet, points: P[], w: number) => void (s.ink += outline(points, { w, seed: s.seed++, heavy: 0.6, over: 0.3 }));

// A folder 15 x 12, open: the back with its tab, and the front flap tipped forward.
{
	const s = sheet(31001);
	const back: P[] = [[1, 2], [5.5, 2], [7, 3.6], [13.5, 3.6], [13.5, 11], [1, 11]];
	const flap: P[] = [[1, 11], [3.2, 5.6], [14.6, 5.6], [12.6, 11]];
	const marks = part(s, () => {
		dab(s, back, MANILA);
		dab(s, flap, MANILA);
		ring(s, back, 0.85);
		ring(s, flap, 0.85);
	});
	save('pages-files-r6-tree-folder', finish(s, '0 0 15 12', [], marks));
}

// A file 12 x 15 with its corner folded down and two lines of writing.
{
	const s = sheet(31011);
	const shape: P[] = [[1.5, 1], [7.8, 1], [10.8, 4], [10.8, 14], [1.5, 14]];
	ring(s, shape, 0.85);
	ink(s, [[7.8, 1.2], [7.8, 4], [10.6, 4]], 0.6, 0.1);
	ink(s, [[3.6, 7.6], [8.6, 7.4]], 0.45, 0.1);
	ink(s, [[3.6, 10.2], [7.4, 10.1]], 0.45, 0.1);
	save('pages-files-r6-tree-file', finish(s, '0 0 12 15', [shape]));
}

// A loose file 24 x 30, lying on the paper: pink, its corner folded, a shadow hatched on its right.
{
	const s = sheet(31021);
	const shape: P[] = [[3, 2], [15.5, 2], [21, 7.5], [21, 27.5], [3, 27.5]];
	shade(s, [[21, 8], [23.2, 9.5], [23.2, 29.4], [4.5, 29.4], [3, 27.5], [21, 27.5]], -0.9, 1.4);
	const marks = part(s, () => {
		dab(s, shape, PINK);
		ring(s, shape, 1.2);
		ink(s, [[15.5, 2.3], [15.5, 7.5], [20.7, 7.5]], 0.8, 0.1);
		for (const [y, end] of [[13, 17], [17, 15.5], [21, 16.5]] as const) ink(s, [[6.5, y], [end, y - 0.2]], 0.55, 0.1);
	});
	save('pages-files-r6-tree-loose', finish(s, '0 0 24 30', [], marks));
}

// An indent guide, 2 x 120: one long faint line, shown only as far as its folder reaches.
{
	const s = sheet(31031);
	ink(s, [[1, 0], [1.15, 30], [0.9, 60], [1.1, 90], [1, 120]], 0.4, 0);
	save('pages-files-r6-tree-guide', finish(s, '0 0 2 120', []));
}

// A branch from the guide into a row, 4 x 6: down, round the corner, out to the icon.
{
	const s = sheet(31041);
	ink(s, [[0.5, 0], [0.55, 3.2], [1.4, 4.2], [3.8, 4.3]], 0.4, 0);
	save('pages-files-r6-tree-tick', finish(s, '0 0 4 6', []));
}

// The browser window, 102 x 94: three lights and the address field over the page.
{
	const s = sheet(31051);
	const outer = roundRect(1.5, 1.5, 100.5, 92.5, 5);
	ring(s, outer, 1.5);
	ink(s, [[1.8, 15], [100.2, 15.2]], 1);
	for (const x of [7.5, 12.5, 17.5]) dot(s, x, 8.3, 1.3);
	ring(s, roundRect(23, 3.8, 97.5, 12.8, 4.4), 0.8);
	save('pages-files-r6-tree-window', finish(s, '0 0 102 94', [outer]));
}

// A yellow wash, 120 x 20, under the folder a file is held over.
{
	const s = sheet(31061);
	dab(s, box(2, 1.5, 118, 18.5), YELLOW);
	save('pages-files-r6-tree-wash', finish(s, '0 0 120 20', []).replace('<svg ', '<svg preserveAspectRatio="none" '));
}

// The pencil arrows, one 200 x 150 frame (the scene's size) per tree row, from past the file's name to the address field.
{
	const s = sheet(31071);
	for (let row = 0; row < 10; row++) {
		const top = row * 150;
		const y = 11 + row * 10 + top;
		const end: P = [95, 9 + top];
		const curve: P[] = Array.from({ length: 14 }, (_, i) => {
			const t = i / 13;
			const u = 1 - t;
			const c1: P = [84, y];
			const c2: P = [80, end[1]];
			return [u ** 3 * 66 + 3 * u * u * t * c1[0] + 3 * u * t * t * c2[0] + t ** 3 * end[0], u ** 3 * y + 3 * u * u * t * c1[1] + 3 * u * t * t * c2[1] + t ** 3 * end[1]];
		});
		ink(s, curve, 0.8, 0.4);
		ink(s, [[end[0] - 3.6, end[1] - 2.6], end, [end[0] - 3.8, end[1] + 2.4]], 0.8, 0.1);
	}
	save('pages-files-r6-tree-arrows', `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 200 1500"><path d="${s.ink}"/></svg>`);
}

// The hats page's one hat, 48 x 36: a felt top hat with a yellow band, standing on its brim.
{
	const s = sheet(31081);
	const crown: P[] = [[13, 29], [14.5, 6], [34, 6], [35.5, 29]];
	const band: P[] = [[13.4, 23], [35.1, 23], [35.4, 28.6], [13.1, 28.6]];
	const brim: P[] = [...arc(24, 30, 20, 4.2, 180, 360, 16), ...arc(24, 30, 20, 3, 0, 180, 16)];
	const top = ellipse(24.2, 6, 9.8, 2.2, 18);
	shade(s, [[30, 7], [34, 6], [35.4, 23], [31, 23]], -1.1, 1.3);
	const marks = part(s, () => {
		dab(s, brim, FELT);
		dab(s, crown, FELT);
		dab(s, top, FELT);
		dab(s, band, YELLOW);
		ring(s, brim, 1.1);
		ring(s, crown, 1.2);
		ring(s, top, 0.8);
		ring(s, band, 0.7);
	});
	save('pages-files-r6-tree-hat', finish(s, '0 0 48 36', [], marks));
}

// The boots page's one boot, 40 x 40: a left boot, toe to the left, laced up the front.
{
	const s = sheet(31091);
	const boot: P[] = [[16, 3], [30, 3], [30.5, 30], [33, 33], [33, 36.5], [4, 36.5], [3.5, 32], [6, 29], [15, 26.5]];
	const sole: P[] = [[3.6, 33.6], [33, 33.6], [33, 37], [3.8, 37]];
	shade(s, [[26, 4], [30, 3], [30.5, 30], [26.5, 30]], -1.1, 1.3);
	const marks = part(s, () => {
		dab(s, boot, LEATHER);
		ring(s, boot, 1.2);
		ring(s, sole, 0.8);
		ink(s, [[15.5, 6.5], [30, 6.6]], 0.6);
		for (const y of [11, 15.5, 20, 24.5]) ink(s, [[15, y], [19.5, y + 2.4], [15.2, y + 4]], 0.5, 0.1);
	});
	save('pages-files-r6-tree-boot', finish(s, '0 0 40 40', [], marks));
}

// The not-found page's mug, 60 x 30: the site's mug peeking over the page's dashed line, one brow up.
{
	const s = sheet(31101);
	const body: P[] = [[16, 27], [17, 8], ...arc(30, 8, 13, 2.6, 180, 360, 12).slice(1, -1), [43, 8], [44, 27]];
	const rim = ellipse(30, 8, 13, 2.6, 18);
	const marks = part(s, () => {
		dab(s, body, CREAM);
		ring(s, body, 1.1);
		ring(s, rim, 0.8);
		ring(s, [...arc(46, 17, 5, 5.5, -80, 80, 10)], 0.9);
		for (const x of [25, 35]) dot(s, x, 17, 1.3);
		ink(s, [[22.6, 12.4], [27, 13.4]], 0.6);
		ink(s, [[33, 11.6], [37.4, 12.8]], 0.6);
		ink(s, [[28, 22], [32, 21.6]], 0.6);
	});
	save('pages-files-r6-tree-mug', finish(s, '0 0 60 30', [], marks));
}
