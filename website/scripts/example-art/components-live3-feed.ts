// The Components "your state reaches the component" take 1: a photo app's window (top bar, profile card, a friend's photo of a lake with a comment under it, the switch-account tray) and the three accounts' round photos: Robin, Mo and Biscuit the cat.
import { PINK, YELLOW, arc, dot, draw, guy, loop, shade, sheet, write } from './kit.ts';
import type { Sheet } from './kit.ts';
import type { P } from '../../components/figures/ink/ink.ts';
import { ellipse, roundRect } from '../../components/figures/ink/desk.ts';
import { BLUE, GREEN, finish, onAccent } from './computed-chain-kit.ts';
import { pathOf } from '../../components/figures/ink/ink.ts';

const GINGER = '#f0b26a';

const tint = (s: Sheet, poly: P[], colour: string) =>
	void (s.wash += `<path fill="${colour}" opacity=".85" d="${pathOf(poly, true)}"/>`);

// The window, 240 x 150, and the tray under it, 240 x 46: the frames the photos and the comment sit in.
function feed(): string {
	const s = sheet(9101);
	const frame = roundRect(4, 4, 236, 150, 7);
	const card = roundRect(12, 34, 96, 142, 5);
	const photo = roundRect(104, 34, 228, 104, 3);
	const bubble = roundRect(132, 111, 228, 135, 6);
	const tray = roundRect(4, 156, 236, 196, 7);
	loop(s, frame, 1.5);
	draw(s, [[5, 26], [235, 26.4]], 1.1);
	for (const y of [11, 15, 19]) draw(s, [[13, y], [24, y]], 1.1);
	loop(s, ellipse(196, 15, 5, 5, 16), 1);
	draw(s, [[199.6, 18.6], [203.5, 22.5]], 1.2);
	loop(s, card, 1.2);
	for (const [y, to] of [[118, 84], [126, 76], [134, 82]] as P[]) draw(s, [[24, y], [40, y - 0.6], [56, y + 0.5], [to, y]], 0.7);
	loop(s, photo, 1.2);
	// A friend's photo: a lake under two hills, the sun, a pine on the shore.
	draw(s, [[105, 82], [126, 58], [140, 70], [160, 48], [184, 74], [200, 64], [227, 82]], 1.1);
	shade(s, [[160, 48], [184, 74], [200, 64], [227, 82], [140, 82], [150, 60]], -0.9, 2.4);
	loop(s, ellipse(206, 46, 6, 6, 18), 0.9);
	for (const x of [116, 138, 172, 210]) draw(s, [[x, 90 + (x % 3)], [x + 10, 90 + (x % 3)]], 0.6);
	for (const x of [124, 186, 198]) draw(s, [[x, 97], [x + 8, 97]], 0.5);
	draw(s, [[105, 84], [227, 84.4]], 0.8);
	draw(s, [[118, 82], [118, 66]], 0.9);
	draw(s, [[112, 78], [118, 64], [124, 78], [112, 78]], 0.9);
	loop(s, bubble, 0.9);
	loop(s, tray, 1.2);
	const paper = [frame, tray];
	return finish(s, '0 0 240 200', paper);
}

// One round photo, 80 x 80, cut from a drawn head and shoulders on a coloured ground.
function face(seed: number, colour: string, skin: string, hair: string, inner: string): string {
	const s = sheet(seed);
	const ring = ellipse(40, 40, 38, 38, 48);
	loop(s, ring, 1.4);
	const body = inner.replace(/^<svg[^>]*>/, '<svg x="-2" y="0" width="84" height="84" viewBox="18 8 84 84">');
	return finish(s, '0 0 80 80', [], '')
		.replace('</style>', `</style><clipPath id="c"><circle cx="40" cy="40" r="38"/></clipPath><circle cx="40" cy="40" r="38" fill="${colour}" opacity=".85"/><g clip-path="url(#c)"><path d="M22 84 Q24 70 40 66 Q56 70 58 84Z" fill="#fbf6ea" opacity=".9"/>${hair}<ellipse cx="40" cy="42" rx="21" ry="25" fill="${skin}"/>${body}</g>`);
}

function cat(): string {
	const s = sheet(9301);
	const head: P[] = [...arc(40, 46, 25, 21, -10, 190, 24), [14, 38], [17, 16], [28, 28], [40, 25], [52, 28], [63, 16], [66, 38]];
	const ears = [[[18, 22], [19, 30], [25, 28]], [[62, 22], [61, 30], [55, 28]]] as P[][];
	const nose: P[] = [[37, 50], [43, 50], [40, 53.5]];
	tint(s, head, GINGER);
	tint(s, [...arc(40, 58, 13, 10, 0, 180, 12)], '#fbf6ea');
	for (const ear of ears) tint(s, ear, PINK);
	tint(s, nose, PINK);
	const marks = onAccent(s, () => {
		loop(s, head, 1.4);
		for (const ear of ears) draw(s, ear, 0.7);
		for (const x of [30, 50]) {
			loop(s, ellipse(x, 42, 4.6, 4.2, 14), 1);
			draw(s, [[x, 38.6], [x, 45.4]], 1.6);
		}
		loop(s, nose, 0.7);
		draw(s, [[40, 53.5], [40, 56], [36, 58.5]], 0.9);
		draw(s, [[40, 56], [44, 58.5]], 0.9);
		for (const side of [-1, 1])
			for (const dy of [-2, 1.5]) draw(s, [[40 + side * 8, 54 + dy * 0.4], [40 + side * 25, 52 + dy * 1.8]], 0.5);
		for (const x of [32, 40, 48]) draw(s, [[x, 27], [x + 0.6, 33]], 1);
		dot(s, 26, 50, 0.6);
		dot(s, 54, 50, 0.6);
		draw(s, [[18, 74], [24, 64]], 1.2);
		draw(s, [[62, 74], [56, 64]], 1.2);
		shade(s, [[48, 30], [64, 38], [64, 56], [52, 64]], -0.9, 2.6);
	});
	const inner = finish(s, '0 0 80 80', [head], marks);
	const ring = sheet(9302);
	loop(ring, ellipse(40, 40, 38, 38, 48), 1.4);
	return finish(ring, '0 0 80 80', [], '')
		.replace('</style>', `</style><clipPath id="c"><circle cx="40" cy="40" r="38"/></clipPath><circle cx="40" cy="40" r="38" fill="${YELLOW}" opacity=".85"/><g clip-path="url(#c)">${inner.replace(/^<svg[^>]*>/, '<svg width="80" height="80" viewBox="0 0 80 80">')}</g>`);
}

// A photo is the same in both themes: dark ink on its coloured ground.
const flat = (art: string) => art.replace(/@media\(prefers-color-scheme:dark\)\{(?:[^{}]*\{[^{}]*\})*\}/g, '');

write('components-live3-feed', feed());
write('components-live3-robin', flat(face(9201, BLUE, '#eec39a', '<path d="M16 70 Q11 40 22 22 Q40 10 58 22 Q69 40 64 70Z" fill="#8a5a3a"/>', guy({ seed: 9211, hair: 'long', mouth: 'grin', top: 'tee', bust: true }))));
write('components-live3-mo', flat(face(9221, GREEN, '#b97f55', '<ellipse cx="40" cy="32" rx="27" ry="24" fill="#4a3628"/>', guy({ seed: 9231, hair: 'curly', glasses: true, beard: 'full', mouth: 'smile', top: 'hoodie', bust: true }))));
write('components-live3-biscuit', flat(cat()));
