import { PINK, YELLOW, arc, dab, dot, draw, guy, loop, shade, sheet, svg, write } from './kit.ts';
import type { P } from '../../components/figures/ink/ink.ts';

function cup(ready: boolean): string {
	const s = sheet(311);
	const body: P[] = [[36, 44], [84, 44], [77, 112], [43, 112]];
	const sleeve: P[] = [[39, 62], [81, 62], [78, 92], [42, 92]];
	dab(s, sleeve, YELLOW);
	loop(s, body, 1.7);
	loop(s, [[31, 36], [89, 36], [87, 45], [33, 45]], 1.6);
	draw(s, [[38, 36], [41, 28], [79, 28], [82, 36]], 1.5);
	draw(s, sleeve.slice(0, 2), 1.1);
	draw(s, sleeve.slice(2), 1.1);
	dab(s, [[55, 70], [60, 66], [65, 70], [60, 82]], PINK);
	draw(s, [[60, 83], [53, 74], [55, 69], [60, 72], [65, 69], [67, 74], [60, 83]], 1.1);
	shade(s, [[70, 46], [84, 46], [77, 110], [68, 110]], -0.9, 2.8);
	if (ready) {
		for (const x of [48, 60, 72]) draw(s, [[x, 22], [x - 4, 16], [x + 3, 10], [x - 2, 3]], 1.1);
		for (const [x, y] of [[20, 30], [100, 24], [104, 70], [16, 78]] as P[]) {
			draw(s, [[x - 5, y], [x + 5, y]], 1);
			draw(s, [[x, y - 5], [x, y + 5]], 1);
		}
	}
	return svg(s);
}

write('home-cup', cup(false));
write('home-cup-ready', cup(true));

function grandalfCheers(): string {
	const s = sheet(331);
	for (const [x, y, r] of [[22, 34, 6], [100, 26, 7], [104, 62, 5], [16, 70, 4]]) {
		dab(s, [[x - r, y], [x, y - r], [x + r, y], [x, y + r]], YELLOW);
		draw(s, [[x - r, y], [x + r, y]], 1);
		draw(s, [[x, y - r], [x, y + r]], 1);
	}
	const base = guy({ seed: 53, head: [18, 23], hair: 'long', eyes: 'dots', mouth: 'grin', beard: 'long', hat: 'wizard', top: 'robe', accent: [YELLOW, 'hat'] });
	return base.replace('</svg>', `${s.wash}<path class="i" d="${s.ink}"/></svg>`);
}

write('reading-wave', grandalfCheers());

function hobbitHome(): string {
	const s = sheet(351);
	const hill = arc(75, 112, 74, 100, 180, 360, 30);
	const leaf = arc(99, 76, 8, 30, 0, 360, 20);
	dab(s, leaf, YELLOW);
	draw(s, hill, 1.6);
	for (let i = 3; i < 28; i += 2) {
		const [x, y] = hill[i]!;
		draw(s, [[x - 2, y + 1], [x - 1, y - 6], [x + 1, y], [x + 3, y - 5], [x + 4, y + 1]], 0.8);
	}
	loop(s, [[104, 30], [104, 8], [116, 8], [116, 38]], 1.4);
	draw(s, [[110, 4], [107, -2], [113, -7], [109, -13]], 0.9);
	loop(s, arc(62, 76, 30, 30, 0, 360, 32), 1.6);
	loop(s, arc(62, 76, 36, 36, 0, 360, 36), 1.8);
	for (let a = 0; a < 360; a += 30) {
		const r = (a * Math.PI) / 180;
		draw(s, [[62 + Math.cos(r) * 30, 76 + Math.sin(r) * 30], [62 + Math.cos(r) * 36, 76 + Math.sin(r) * 36]], 0.9);
	}
	loop(s, leaf, 1.5);
	shade(s, leaf, -0.9, 3);
	dot(s, 99, 76, 2);
	const pane = arc(126, 84, 9, 9, 0, 360, 16);
	dab(s, pane, YELLOW);
	loop(s, pane, 1.3);
	draw(s, [[117, 84], [135, 84]], 0.8);
	draw(s, [[126, 75], [126, 93]], 0.8);
	draw(s, [[0, 113], [150, 113]], 1.4);
	for (const [x, y] of [[20, 96], [14, 104], [26, 106]]) {
		dab(s, arc(x, y, 3, 3, 0, 360, 8), PINK);
		draw(s, [[x, y + 3], [x, 113]], 0.7);
	}
	return svg(s, '0 -14 150 134');
}

write('reading-door', hobbitHome());

/** Six stages side by side: a shoot in a pot, a leaf more each time, then a flower. */
function sprout(): string {
	const s = sheet(371);
	for (let k = 0; k < 6; k++) {
		const x = k * 120 + 60;
		const top = 74 - k * 11;
		dab(s, [[x - 15, 93], [x + 15, 93], [x + 12, 115], [x - 12, 115]], PINK);
		loop(s, [[x - 20, 84], [x + 20, 84], [x + 20, 92], [x - 20, 92]], 1.6);
		loop(s, [[x - 16, 92], [x + 16, 92], [x + 12, 116], [x - 12, 116]], 1.6);
		shade(s, [[x + 4, 94], [x + 15, 94], [x + 11, 114], [x + 3, 114]], -0.9, 2.6);
		draw(s, [[x, 84], [x + 2, (84 + top) / 2], [x, top]], 1.5);
		for (let i = 0; i <= k; i++) {
			const side = i % 2 ? 1 : -1;
			const y = 78 - i * 11;
			const leaf: P[] = [[x, y], [x + side * 8, y - 9], [x + side * 20, y - 8], [x + side * 11, y + 1]];
			dab(s, leaf, YELLOW);
			loop(s, leaf, 1.2);
			draw(s, [[x, y], [x + side * 18, y - 7]], 0.7);
		}
		if (k === 5) {
			for (let a = 0; a < 360; a += 60) {
				const r = (a * Math.PI) / 180;
				const petal = arc(x + Math.cos(r) * 8, top - 6 + Math.sin(r) * 8, 5, 5, 0, 360, 10);
				dab(s, petal, PINK);
				loop(s, petal, 1);
			}
			dab(s, arc(x, top - 6, 4, 4, 0, 360, 8), YELLOW);
			loop(s, arc(x, top - 6, 4, 4, 0, 360, 10), 1.1);
		}
	}
	return svg(s, '0 0 720 120');
}

write('sprout', sprout());
