// Feed take 4 for the Lists page: the banner across the top of your profile and the pin over your pinned post.
import { YELLOW, arc, dab, draw, loop, shade, sheet, svg, write } from './kit.ts';
import type { P } from '../../components/figures/ink/ink.ts';
import { ellipse } from '../../components/figures/ink/desk.ts';
import { GREEN } from './computed-chain-kit.ts';

const SKY = '#a9cbe8';
const PINK = '#f7a8c4';

const hill = (x0: number, x1: number, top: number, base: number): P[] => [
	...arc((x0 + x1) / 2, base, (x1 - x0) / 2, base - top, 180, 360, 18),
	[x1, base],
	[x0, base],
];

// A wide strip of sky over two hills, with the sun coming up behind them.
function banner(): string {
	const s = sheet(8401);
	dab(s, [[0, 0], [240, 0], [240, 60], [0, 60]], SKY);
	dab(s, ellipse(176, 26, 13, 13, 24), YELLOW);
	draw(s, arc(176, 26, 13, 13, 165, 375, 20), 1.3);
	for (let i = 0; i < 7; i++) {
		const a = ((200 + i * 23) * Math.PI) / 180;
		draw(s, [[176 + Math.cos(a) * 18, 26 + Math.sin(a) * 18], [176 + Math.cos(a) * 24, 26 + Math.sin(a) * 24]], 1.1);
	}
	const back = hill(110, 250, 30, 60);
	const front = hill(-20, 150, 22, 60);
	dab(s, back, GREEN);
	dab(s, front, GREEN);
	draw(s, back.slice(0, 19).filter(([x]) => x > 128), 1.4);
	draw(s, front.slice(0, 19), 1.5);
	shade(s, [[150, 40], [190, 32], [240, 38], [240, 60], [150, 60]], -0.9, 3);
	draw(s, [[28, 14], [34, 11], [40, 14]], 1);
	draw(s, [[44, 20], [49, 17], [54, 20]], 1);
	draw(s, [[1, 1], [239, 1], [239, 59], [1, 59], [1, 1]], 1.4);
	// Ink on pastels stays dark in both themes.
	return svg(s, '0 0 240 60')
		.replace('<svg ', '<svg preserveAspectRatio="none" ')
		.replace(/@media\(prefers-color-scheme:dark\)\{[^}]*\}[^}]*\}\}/, '');
}

// A push pin, leaning, 40 x 40.
function pin(): string {
	const s = sheet(8411);
	const head = ellipse(25, 14, 8, 8, 20);
	const collar: P[] = [[17, 18], [21, 22], [16, 27], [12, 24]];
	dab(s, head, PINK);
	dab(s, collar, PINK);
	loop(s, head, 1.4);
	loop(s, collar, 1.2);
	draw(s, [[14, 26], [6, 34]], 1.4);
	return svg(s, '0 0 40 40');
}

write('ls-feed-4-banner', banner());
write('ls-feed-4-pin', pin());
