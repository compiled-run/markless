// The feed takes for the Lists page: the faces on each post, the "Show 1 post" pill and the Follow button.
import { PINK, YELLOW, arc, dab, dot, draw, guy, loop, shade, sheet, svg, write } from './kit.ts';
import type { Guy, Sheet } from './kit.ts';
import type { P } from '../../components/figures/ink/ink.ts';
import { pathOf } from '../../components/figures/ink/ink.ts';
import { ellipse, roundRect } from '../../components/figures/ink/desk.ts';
import { GREEN, finish, onAccent } from './computed-chain-kit.ts';

const BLUE = '#a9cbe8';
const PEACH = '#f5d38a';
const ORANGE = '#f0a35e';
const FACE = 100;
const DARK_RULE = /@media\(prefers-color-scheme:dark\)\{[^}]*\}[^}]*\}\}/;
const INK = '<style>.i{fill:#2d2a24}.h{fill:none;stroke:#2d2a24;stroke-width:.7;stroke-linecap:round;opacity:.75}</style>';

// A face from kit.ts, placed at x, y and scaled to `size`, always in dark ink.
const nest = (look: Guy, x: number, y: number, size: number) =>
	guy(look)
		.replace(/<svg [^>]*>/, `<svg x="${x}" y="${y}" width="${size}" height="${size}" viewBox="18 8 84 84">`)
		.replace(DARK_RULE, '');

const marks = (s: Sheet) => `${s.wash}<path class="h" d="${s.hatch}"/><path class="i" d="${s.ink}"/>`;

// Pastel discs in a row, one picture clipped into each.
function faces(art: [(x: number) => string, string][], seed: number): string {
	const rings = sheet(seed);
	let body = '';
	art.forEach(([picture, colour], i) => {
		const x = i * FACE;
		const disc = ellipse(x + 50, 50, 46, 46, 40);
		dab(rings, disc, colour);
		body += `<clipPath id="c${i}"><circle cx="${x + 50}" cy="50" r="46"/></clipPath>`;
		body += `<g clip-path="url(#c${i})">${picture(x)}</g>`;
		loop(rings, disc, 1.6);
	});
	const discs = rings.wash.replaceAll('opacity=".85"', '');
	return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${FACE * art.length} 100">${INK}${discs}${body}<path class="i" d="${rings.ink}"/></svg>`;
}

const heart = (cx: number, cy: number, r: number): P[] => [
	[cx, cy + r * 1.3], [cx - r * 1.2, cy + r * 0.2], ...arc(cx - r * 0.6, cy - r * 0.4, r * 0.65, r * 0.65, 150, 330, 8),
	[cx, cy - r * 0.5], ...arc(cx + r * 0.6, cy - r * 0.4, r * 0.65, r * 0.65, 210, 390, 8), [cx + r * 1.2, cy + r * 0.2],
];

// Two people cheek to cheek under a little heart: the engaged couple.
function couple(x: number): string {
	const s = sheet(8111);
	dab(s, heart(x + 50, 22, 7), PINK);
	loop(s, heart(x + 50, 22, 7), 1.2);
	draw(s, [[x + 57, 74], [x + 61, 70], [x + 64, 73]], 1);
	dab(s, ellipse(x + 60, 72, 2.6, 2.6, 10), YELLOW);
	return (
		nest({ seed: 8101, head: [19, 23], hair: 'long', eyes: 'lids', mouth: 'grin', top: 'crew', bust: true }, x - 4, 22, 66) +
		nest({ seed: 8103, head: [20, 23], hair: 'quiff', eyes: 'lids', mouth: 'grin', top: 'blazer', bust: true }, x + 38, 22, 66) +
		marks(s)
	);
}

// A boy with a tear, and the empty bowl beside him.
function boy(x: number): string {
	const s = sheet(8121);
	const bowl = ellipse(x + 72, 74, 13, 11, 24);
	dab(s, ellipse(x + 72, 78, 11, 6, 18), '#7fb0d8');
	loop(s, bowl, 1.2);
	draw(s, [[x + 63, 65], [x + 81, 65]], 1);
	dab(s, ellipse(x + 26, 60, 2.6, 3.8, 10), '#7fb0d8');
	loop(s, ellipse(x + 26, 60, 2.6, 3.8, 10), 0.8);
	return nest({ seed: 8123, head: [18, 21], hair: 'messy', eyes: 'wide', mouth: 'frown', top: 'tee', bust: true }, x - 4, 14, 84) + marks(s);
}

function priya(x: number): string {
	const s = sheet(8131);
	const cup: P[] = [[x + 70, 70], [x + 88, 70], [x + 86, 92], [x + 72, 92]];
	dab(s, cup, PEACH);
	loop(s, cup, 1.2);
	for (const dx of [74, 80]) draw(s, [[x + dx, 66], [x + dx + 2, 61], [x + dx, 56]], 0.9);
	return nest({ seed: 8133, head: [19, 24], hair: 'curly', eyes: 'lids', mouth: 'flat', top: 'hoodie', bust: true }, x - 2, 10, 90) + marks(s);
}

// A crown and dark glasses.
function king(x: number): string {
	const s = sheet(8211);
	const crown: P[] = [[x + 34, 30], [x + 34, 14], [x + 42, 22], [x + 50, 10], [x + 58, 22], [x + 66, 14], [x + 66, 30]];
	dab(s, crown, YELLOW);
	loop(s, crown, 1.3);
	for (const side of [-1, 1]) {
		const lens = ellipse(x + 50 + side * 8.5, 48, 7, 5.5, 16);
		s.ink += pathOf(lens, true);
	}
	draw(s, [[x + 41, 46], [x + 59, 46]], 1.2);
	return nest({ seed: 8213, head: [20, 23], hair: 'flat', eyes: 'dots', mouth: 'smirk', top: 'blazer', accent: [YELLOW, 'chest'], bust: true }, x + 4, 12, 92) + marks(s);
}

// A dentist's round mirror on a headband.
function dentist(x: number): string {
	const s = sheet(8221);
	draw(s, arc(x + 50, 44, 23, 6, 180, 360, 12), 1.3);
	const mirror = ellipse(x + 50, 38, 10, 10, 22);
	s.wash += `<path fill="#f4f7fb" d="${pathOf(mirror, true)}"/>`;
	loop(s, mirror, 1.4);
	loop(s, ellipse(x + 50, 38, 3, 3, 10), 0.9);
	draw(s, arc(x + 50, 38, 6.5, 6.5, 200, 260, 4), 0.9);
	return nest({ seed: 8223, head: [20, 24], hair: 'sides', eyes: 'wide', mouth: 'grin', top: 'crew', bust: true }, x + 4, 14, 92) + marks(s);
}

// A flame with a loudhailer's mouth.
function flame(x: number): string {
	const s = sheet(8231);
	const outer: P[] = [
		[x + 50, 92], ...arc(x + 50, 66, 26, 26, 90, 200, 8), [x + 30, 40], [x + 40, 50], [x + 42, 22], [x + 54, 36], [x + 60, 12], [x + 70, 42], ...arc(x + 50, 66, 26, 26, 340, 450, 8),
	];
	const inner: P[] = [[x + 50, 88], ...arc(x + 50, 72, 14, 16, 90, 200, 6), [x + 44, 52], [x + 52, 60], [x + 58, 46], ...arc(x + 50, 72, 14, 16, 330, 450, 6)];
	dab(s, outer, ORANGE);
	dab(s, inner, YELLOW);
	loop(s, outer, 1.5);
	loop(s, inner, 1);
	dot(s, x + 44, 66, 1.8);
	dot(s, x + 56, 66, 1.8);
	loop(s, ellipse(x + 50, 76, 5, 4, 12), 1.1);
	shade(s, [[x + 62, 50], [x + 72, 60], [x + 74, 80], [x + 64, 84]], -0.9, 2.6);
	return marks(s);
}

// A tooth with a smile, holding a length of floss.
function tooth(x: number): string {
	const s = sheet(8241);
	const shape: P[] = [
		...arc(x + 50, 42, 24, 22, 180, 360, 14), [x + 72, 60], [x + 64, 90], [x + 56, 90], [x + 50, 70], [x + 44, 90], [x + 36, 90], [x + 28, 60],
	];
	s.wash += `<path fill="#fffaf0" d="${pathOf(shape, true)}"/>`;
	loop(s, shape, 1.6);
	dot(s, x + 42, 42, 1.9);
	dot(s, x + 58, 42, 1.9);
	draw(s, arc(x + 50, 50, 7, 5, 20, 160, 8), 1.3);
	draw(s, [[x + 10, 30], [x + 26, 58], [x + 50, 64], [x + 74, 58], [x + 92, 28]], 0.9);
	dab(s, ellipse(x + 38, 52, 3, 2, 8), PINK);
	dab(s, ellipse(x + 62, 52, 3, 2, 8), PINK);
	shade(s, [[x + 60, 26], [x + 72, 40], [x + 70, 60], [x + 62, 56]], -0.9, 2.6);
	return marks(s);
}

// "Show 1 post": a blue pill with the arrow and the boy's face; the words are the button's text.
function pill(): string {
	const s = sheet(8301);
	const edge = roundRect(3, 3, 197, 45, 20);
	dab(s, edge, BLUE);
	const ink = onAccent(s, () => {
		loop(s, edge, 1.6);
		draw(s, [[24, 35], [24, 13]], 1.8);
		draw(s, [[16, 21], [24, 12], [32, 21]], 1.8);
	});
	return finish(s, '0 0 200 48', [], ink);
}

// The Follow button: filled in ink, then the outline it becomes once you follow.
function follow(): string {
	const s = sheet(8401);
	const filled = roundRect(3, 3, 117, 41, 18);
	s.ink += pathOf(filled, true);
	loop(s, roundRect(123, 3, 237, 41, 18), 1.6);
	return svg(s, '0 0 240 44');
}

write('ls-feed-1-faces', faces([[couple, PINK], [boy, BLUE], [priya, PEACH]], 8001));
write('ls-feed-1-pill', pill());
write('ls-feed-2-faces', faces([[king, YELLOW], [dentist, BLUE], [flame, PINK], [tooth, GREEN]], 8002));
write('ls-feed-2-follow', follow());
