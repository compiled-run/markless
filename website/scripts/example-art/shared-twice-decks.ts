// Two turntables for the Shared "give each group its own copy" sample: a deck seen from above, a record for each, and the start button.
// Run from website/: node --experimental-strip-types scripts/example-art/shared-twice-decks.ts
import { PINK, YELLOW, arc, dab, dot, draw, loop, shade, sheet, write } from './kit.ts';
import type { P } from '../../components/figures/ink/ink.ts';
import { ellipse, roundRect } from '../../components/figures/ink/desk.ts';
import { box, finish, frames, part } from './shared-kit.ts';

// A deck 120 x 110 from above: the platter centred on (52, 52), r 40; the tonearm's pivot at (104, 18); the start button x 8 to 30, y 90 to 104.
function deck(): string {
	const s = sheet(26101);
	let marks = '';
	marks += part(s, () => {
		const plinth = roundRect(2, 2, 118, 108, 5);
		dab(s, plinth, '#b8b4ac');
		loop(s, plinth, 1.8);
		const platter = ellipse(52, 52, 42, 42, 40);
		dab(s, platter, '#8e939a');
		loop(s, platter, 1.4);
		// The strobe dots round the platter's edge.
		for (let i = 0; i < 36; i++) {
			const a = (i / 36) * Math.PI * 2;
			dot(s, 52 + Math.cos(a) * 41, 52 + Math.sin(a) * 41, 0.5);
		}
		// The pitch fader's slot down the right, and its handle.
		const slot = roundRect(108, 50, 112, 100, 2);
		dab(s, slot, '#4a4f55');
		const handle = roundRect(104, 72, 116, 78, 1);
		dab(s, handle, '#eeeae2');
		loop(s, handle, 0.9);
		shade(s, box(4, 104, 116, 107), -0.4, 2);
	});
	return finish(s, '0 0 120 110', [], marks);
}

// The tonearm, drawn on its own so it sits over the record: pivot, arm and headshell.
function arm(): string {
	const s = sheet(26201);
	const marks = part(s, () => {
		const base = ellipse(104, 18, 8, 8, 18);
		dab(s, base, '#9a9ea3');
		loop(s, base, 1.1);
		draw(s, [[104, 18], [100, 56], [86, 74]], 2.2);
		const shell: P[] = [[80, 72], [88, 70], [90, 78], [82, 80]];
		dab(s, shell, '#3b3a38');
		loop(s, shell, 0.9);
		loop(s, ellipse(104, 18, 3, 3, 10), 0.7);
	});
	return finish(s, '0 0 120 110', [], marks);
}

// A record with a coloured label, 80 across; the white mark on the label shows it turning.
function record(seed: number, label: string): string {
	const s = sheet(seed);
	const marks = part(s, () => {
		const disc = ellipse(40, 40, 38, 38, 40);
		dab(s, disc, '#2f2e2c');
		loop(s, disc, 1.2);
		const lab = ellipse(40, 40, 13, 13, 24);
		dab(s, lab, label);
		loop(s, lab, 0.9);
		dot(s, 40, 40, 1.2);
		draw(s, [[40, 30], [40, 34]], 1.4);
	});
	let grooves = '';
	for (const r of [18, 23, 28, 33]) grooves += `<path fill="none" stroke="#6b6966" stroke-width=".5" d="${arc(40, 40, r, r, 0, 359, 30).map(([x, y], i) => `${i ? 'L' : 'M'}${x.toFixed(1)} ${y.toFixed(1)}`).join('')}"/>`;
	return finish(s, '0 0 80 80', [], marks + grooves);
}

// The start-stop button: up, then pressed in and lit.
const start = frames(26301, 22, 14, 2, (s, x, i) =>
	part(s, () => {
		const key = roundRect(x + 1.5, 1.5 + i, x + 20.5, 12.5, 2);
		dab(s, key, i ? '#e0574c' : '#eeeae2');
		loop(s, key, 1.1);
		if (!i) draw(s, [[x + 3, 12.6], [x + 19, 12.8]], 1.2);
	}),
);

write('shared-twice-deck', deck());
write('shared-twice-deck-arm', arm());
write('shared-twice-pink', record(26401, PINK));
write('shared-twice-yellow', record(26402, YELLOW));
write('shared-twice-start', start);
