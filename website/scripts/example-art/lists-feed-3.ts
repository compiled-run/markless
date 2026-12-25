// Feed take 3 for the Lists page: the four faces, two of them spam accounts.
import { PINK, YELLOW, dab, dot, draw, guy, loop, shade, sheet, write } from './kit.ts';
import type { Guy } from './kit.ts';
import type { P } from '../../components/figures/ink/ink.ts';
import { ellipse } from '../../components/figures/ink/desk.ts';
import { GREEN } from './computed-chain-kit.ts';

const BLUE = '#a9cbe8';
const PEACH = '#f5d38a';
const CORAL = '#f2b09f';
const FACE = 100;

// In the order of `face` in feed.ts: you, the rocket, the shouting man, your boss.
const PEOPLE: [Guy | 'rocket', string][] = [
	[{ seed: 8101, head: [20, 24], hair: 'curly', eyes: 'dots', mouth: 'smile', top: 'hoodie', bust: true }, GREEN],
	['rocket', YELLOW],
	[{ seed: 8121, head: [21, 24], hair: 'quiff', eyes: 'big', mouth: 'grin', top: 'tee', bust: true }, CORAL],
	[{ seed: 8131, head: [20, 25], hair: 'sides', eyes: 'lids', mouth: 'flat', glasses: true, top: 'blazer', bust: true }, BLUE],
];

const DARK_RULE = /@media\(prefers-color-scheme:dark\)\{[^}]*\}[^}]*\}\}/;

// A cartoon rocket taking off, for the account that sells followers.
function rocket(x: number): string {
	const s = sheet(8111);
	const body: P[] = [[x + 50, 12], [x + 57, 20], [x + 62, 32], [x + 64, 48], [x + 63, 70], [x + 37, 70], [x + 36, 48], [x + 38, 32], [x + 43, 20]];
	const window = ellipse(x + 50, 42, 6, 6, 16);
	const left: P[] = [[x + 36, 56], [x + 24, 74], [x + 36, 70]];
	const right: P[] = [[x + 64, 56], [x + 76, 74], [x + 64, 70]];
	const flame: P[] = [[x + 40, 72], [x + 50, 94], [x + 60, 72]];
	dab(s, flame, PEACH);
	dab(s, left, PINK);
	dab(s, right, PINK);
	loop(s, body, 1.5);
	loop(s, window, 1.2);
	draw(s, left, 1.3);
	draw(s, right, 1.3);
	draw(s, [[x + 41, 72], [x + 50, 92], [x + 59, 72]], 1.2);
	draw(s, [[x + 46, 74], [x + 50, 84], [x + 54, 74]], 0.9);
	shade(s, [[x + 54, 24], [x + 63, 46], [x + 63, 68], [x + 55, 68]], -0.9, 2.6);
	for (const [dx, dy] of [[-30, -22], [28, -26], [-24, 18], [32, 14]] as const) dot(s, x + 50 + dx, 50 + dy, 1.4);
	return `${s.wash}<path class="h" d="${s.hatch}"/><path class="i" d="${s.ink}"/>`;
}

function faces(): string {
	const rings = sheet(8171);
	let body = '';
	PEOPLE.forEach(([look, colour], i) => {
		const x = i * FACE;
		const disc = ellipse(x + 50, 50, 46, 46, 40);
		dab(rings, disc, colour);
		const face =
			look === 'rocket'
				? rocket(x)
				: guy(look)
						.replace(/<svg [^>]*>/, `<svg x="${x + 4}" y="10" width="92" height="92" viewBox="18 8 84 84">`)
						.replace(DARK_RULE, '');
		body += `<g clip-path="url(#c${i})">${face}</g>`;
		body += `<clipPath id="c${i}"><circle cx="${x + 50}" cy="50" r="46"/></clipPath>`;
		loop(rings, disc, 1.6);
	});
	const style = '<style>.i{fill:#2d2a24}.h{fill:none;stroke:#2d2a24;stroke-width:.7;stroke-linecap:round;opacity:.75}</style>';
	const discs = rings.wash.replaceAll('opacity=".85"', '');
	return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${FACE * PEOPLE.length} 100">${style}${discs}${body}<path class="i" d="${rings.ink}"/></svg>`;
}

write('ls-feed-3-faces', faces());
