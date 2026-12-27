// The people and windows the Shared "every user gets their own copy" figures share: Ana and Ben as small portraits, a browser window, and a phone.
// Run from website/: node --experimental-strip-types scripts/example-art/shared-own-people.ts
import { PINK, YELLOW, arc, dab, draw, loop, sheet, write } from './kit.ts';
import { ellipse, roundRect } from '../../components/figures/ink/desk.ts';
import { GREEN, finish, part, person } from './shared-kit.ts';

// Ana and Ben, each in a round frame 40 wide.
function portrait(seed: number, wash: string, g: Parameters<typeof person>[0]): string {
	const s = sheet(seed);
	const ring = ellipse(20, 20, 18.5, 18.5, 32);
	const marks = part(s, () => {
		dab(s, ring, wash);
		loop(s, ring, 1.2);
	}) + person(g, 2, 2, 36);
	return finish(s, '0 0 40 40', [], marks);
}

// A browser window 160 x 185: three lights, an address field, and a rule under the bar.
function window(seed: number): string {
	const s = sheet(seed);
	const frame = roundRect(2, 2, 158, 183, 5);
	loop(s, frame, 1.6);
	draw(s, [[2.5, 16], [157.5, 16.3]], 1.1);
	loop(s, roundRect(30, 5, 140, 13, 4), 0.8);
	let marks = '';
	for (const [x, colour] of [[9, '#e07a6a'], [15.5, YELLOW], [22, GREEN]] as [number, string][]) {
		marks += part(s, () => {
			const light = ellipse(x, 9, 2.2, 2.2, 12);
			dab(s, light, colour);
			loop(s, light, 0.6);
		});
	}
	draw(s, arc(149, 9, 2.6, 2.6, -40, 250, 12), 0.7);
	return finish(s, '0 0 160 185', [frame], marks);
}

// A phone 100 x 180: the case, the notch, the home bar.
function phone(seed: number): string {
	const s = sheet(seed);
	const body = roundRect(10, 4, 90, 172, 12);
	loop(s, body, 2);
	loop(s, roundRect(14, 8, 86, 168, 9), 0.8);
	loop(s, roundRect(40, 11, 60, 16, 2.5), 0.8);
	draw(s, [[38, 163], [62, 163.2]], 1.4);
	return finish(s, '0 0 100 180', [body]);
}

write('shared-own-ana', portrait(18101, PINK, { seed: 41, hair: 'long', mouth: 'smile', top: 'crew', bust: true }));
write('shared-own-ben', portrait(18102, '#9ec3e0', { seed: 42, hair: 'messy', mouth: 'grin', glasses: true, top: 'hoodie', bust: true }));
write('shared-own-tall-window', window(18201));
write('shared-own-phone', phone(18301));

