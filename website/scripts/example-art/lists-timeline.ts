// The timeline for the Lists page: avatars, the action icons, a divider and the tab marker.
import { PINK, YELLOW, arc, dab, dot, draw, guy, loop, shade, sheet, svg, write } from './kit.ts';
import type { Guy, Sheet } from './kit.ts';
import type { P } from '../../components/figures/ink/ink.ts';
import { ellipse, roundRect } from '../../components/figures/ink/desk.ts';
import { GREEN, finish, onAccent } from './computed-chain-kit.ts';

const BLUE = '#a9cbe8';
const LILAC = '#cbb8e8';
const PEACH = '#f5d38a';
const ORANGE = '#f0a35e';
const FACE = 100;

// The faces, in the order of `face` in posts.ts; each sits on its own pastel disc.
const PEOPLE: [Guy, string][] = [
	[{ seed: 7101, head: [20, 24], hair: 'messy', eyes: 'wide', mouth: 'grin', top: 'hoodie', bust: true }, PINK],
	[{ seed: 7111, head: [21, 24], hair: 'quiff', eyes: 'lids', mouth: 'smirk', glasses: true, top: 'tee', bust: true }, PEACH],
	[{ seed: 7121, hair: 'bald', bust: true }, BLUE],
	[{ seed: 7131, head: [19, 25], hair: 'long', eyes: 'dots', mouth: 'flat', top: 'crew', bust: true }, GREEN],
	[{ seed: 7141, head: [20, 23], hair: 'curly', eyes: 'dots', mouth: 'wobble', beard: 'full', top: 'blazer', bust: true }, LILAC],
];

const DARK_RULE = /@media\(prefers-color-scheme:dark\)\{[^}]*\}[^}]*\}\}/;

// A rubber duck, front on, for the account that only listens.
function duck(x: number): string {
	const s = sheet(7161);
	const head = ellipse(x + 50, 42, 19, 18, 30);
	const body: P[] = [...arc(x + 50, 84, 34, 22, 180, 360, 18), [x + 84, 92], [x + 16, 92]];
	const beak: P[] = [[x + 40, 50], [x + 50, 45], [x + 62, 50], [x + 52, 58]];
	dab(s, body, YELLOW);
	dab(s, head, YELLOW);
	dab(s, beak, ORANGE);
	loop(s, body, 1.5);
	loop(s, head, 1.5);
	loop(s, beak, 1.2);
	draw(s, [[x + 41, 51], [x + 61, 51]], 0.8);
	dot(s, x + 43, 37, 2);
	dot(s, x + 57, 37, 2);
	draw(s, arc(x + 66, 80, 10, 6, 200, 330, 6), 1.1);
	shade(s, arc(x + 50, 84, 30, 18, 20, 160, 10), -0.9, 2.6);
	return `${s.wash}<path class="h" d="${s.hatch}"/><path class="i" d="${s.ink}"/>`;
}

function faces(): string {
	const rings = sheet(7171);
	let body = '';
	PEOPLE.forEach(([look, colour], i) => {
		const x = i * FACE;
		const disc = ellipse(x + 50, 50, 46, 46, 40);
		dab(rings, disc, colour);
		const face = guy(look)
			.replace(/<svg [^>]*>/, `<svg x="${x + 4}" y="10" width="92" height="92" viewBox="18 8 84 84">`)
			.replace(DARK_RULE, '');
		body += `<g clip-path="url(#c${i})">${i === 2 ? duck(x) : face}</g>`;
		body += `<clipPath id="c${i}"><circle cx="${x + 50}" cy="50" r="46"/></clipPath>`;
		loop(rings, disc, 1.6);
	});
	const style = '<style>.i{fill:#2d2a24}.h{fill:none;stroke:#2d2a24;stroke-width:.7;stroke-linecap:round;opacity:.75}</style>';
	const discs = rings.wash.replaceAll('opacity=".85"', '');
	return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${FACE * PEOPLE.length} 100">${style}${discs}${body}<path class="i" d="${rings.ink}"/></svg>`;
}

// The action icons, 40 x 40 each: reply, repost, repost on, like, like on, new posts.
const heart = (x: number): P[] => [
	[x + 20, 33], [x + 8, 22], ...arc(x + 13.5, 15, 7, 7, 150, 330, 8), [x + 20, 13], ...arc(x + 26.5, 15, 7, 7, 210, 390, 8), [x + 32, 22],
];

function repostMarks(s: Sheet, x: number, w: number) {
	draw(s, [[x + 9, 24], [x + 9, 12], [x + 28, 12]], w);
	draw(s, [[x + 24, 8], [x + 29, 12], [x + 24, 16]], w);
	draw(s, [[x + 31, 16], [x + 31, 28], [x + 12, 28]], w);
	draw(s, [[x + 16, 24], [x + 11, 28], [x + 16, 32]], w);
}

function icons(): string {
	const s = sheet(7201);
	loop(s, roundRect(6, 8, 34, 27, 7), 1.5);
	draw(s, [[13, 27], [9, 34], [18, 27]], 1.3);

	repostMarks(s, 40, 1.5);
	const band = ellipse(100, 20, 15, 14, 24);
	dab(s, band, GREEN);
	const on = onAccent(s, () => repostMarks(s, 80, 1.8));

	loop(s, heart(120), 1.5);
	dab(s, heart(160), PINK);
	const liked = onAccent(s, () => loop(s, heart(160), 1.6));

	draw(s, [[220, 33], [220, 8]], 1.6);
	draw(s, [[211, 17], [220, 7], [229, 17]], 1.6);
	return finish(s, '0 0 240 40', [], on + liked);
}

// A long hand-drawn rule between posts, and the marker under the open tab.
function rule(): string {
	const s = sheet(7231);
	draw(s, Array.from({ length: 25 }, (_, i): P => [i * 10, 3 + Math.sin(i * 1.7) * 0.5]), 1.1);
	return svg(s, '0 0 240 6');
}

function marker(): string {
	const s = sheet(7241);
	const swash: P[] = [[4, 4], [76, 3], [78, 9], [3, 10]];
	dab(s, swash, YELLOW);
	const ink = onAccent(s, () => draw(s, [[3, 9], [40, 8.2], [78, 9.2]], 1.8));
	return finish(s, '0 0 80 12', [], ink);
}

write('ls-timeline-faces', faces());
write('ls-timeline-icons', icons());
write('ls-timeline-rule', rule());
write('ls-timeline-marker', marker());
