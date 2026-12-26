// The "What can go in shared()?" drawings on the Shared page: an open box, six things that go in it and two that stay out.
import { PINK, YELLOW, arc, dab, dot, draw, loop, shade, sheet, write } from './kit.ts';
import type { P } from '../../components/figures/ink/ink.ts';
import { ellipse, roundRect } from '../../components/figures/ink/desk.ts';
import { box, finish, onAccent } from './computed-chain-kit.ts';

const name = (part: string) => `shared-goes-in-${part}`;

// The open box, 300 x 250: front face from (24, 42) to (276, 246), flaps open above it.
function crate(): string {
	const s = sheet(7301);
	const face: P[] = box(24, 42, 276, 246);
	loop(s, face, 1.9);
	draw(s, [[36, 30], [264, 30]], 1.4);
	draw(s, [[24, 42], [36, 30]], 1.4);
	draw(s, [[276, 42], [264, 30]], 1.4);
	shade(s, [[36, 31], [264, 31], [274, 41], [26, 41]], -0.9, 2.2);
	loop(s, [[36, 30], [264, 30], [258, 6], [42, 6]], 1.5);
	loop(s, [[24, 42], [36, 30], [16, 6], [3, 18]], 1.5);
	shade(s, [[24, 41], [34, 31], [17, 9], [6, 19]], 0.6, 2.6);
	loop(s, [[276, 42], [264, 30], [284, 6], [297, 18]], 1.5);
	shade(s, [[276, 41], [266, 31], [283, 9], [294, 19]], 0.6, 2.6);
	draw(s, [[18, 247], [282, 248]], 1.2);
	shade(s, [[276, 60], [282, 64], [282, 247], [276, 246]], -0.9, 2);
	return finish(s, '0 0 300 250', [face]);
}

// State: a little slate with a tally of marks kept on it.
function stateSlate(): string {
	const s = sheet(7321);
	const frame = roundRect(5, 11, 55, 47, 3);
	loop(s, frame, 1.6);
	loop(s, roundRect(10, 16, 50, 42, 1.5), 1.1);
	shade(s, [[50, 16], [55, 11], [55, 47], [50, 42]], -0.9, 1.8);
	for (const x of [17, 22, 27, 32]) draw(s, [[x, 22], [x + 0.6, 36]], 1.4);
	draw(s, [[14, 33], [36, 24]], 1.4);
	draw(s, [[40, 29], [40.4, 36]], 1.4);
	return finish(s, '0 0 60 60', [frame]);
}

// Plain values: a calendar page for Date, a folded map for Map, and a ring round three different things for Set.
function values(): string {
	const s = sheet(7341);
	const page = box(4, 14, 34, 50);
	const band = box(4, 14, 34, 22);
	dab(s, band, PINK);
	const bandInk = onAccent(s, () => {
		loop(s, band, 1.2);
		for (const x of [12, 26]) draw(s, [[x, 14.5], [x, 17.5]], 1.6);
	});
	for (const x of [12, 26]) draw(s, [[x, 9.5], [x, 14.5]], 1.6);
	loop(s, page, 1.5);
	for (let row = 0; row < 3; row++) for (let col = 0; col < 4; col++) dot(s, 9 + col * 6.5, 28 + row * 7, 0.9);
	loop(s, ellipse(28.5, 35, 4, 3.6, 12), 1);

	const map: P[] = [[40, 16], [52, 12], [64, 16], [76, 12], [76, 48], [64, 52], [52, 48], [40, 52]];
	loop(s, map, 1.4);
	draw(s, [[52, 12], [52, 48]], 1);
	draw(s, [[64, 16], [64, 52]], 1);
	shade(s, [[52, 13], [64, 17], [64, 51], [52, 47]], -0.9, 2);
	for (let i = 0; i < 5; i++) draw(s, [[44 + i * 5, 42 - i * 4 + (i % 2) * 3], [46.5 + i * 5, 40.5 - i * 4 + (i % 2) * 3]], 0.9);
	draw(s, [[67, 21], [73, 27]], 1.4);
	draw(s, [[73, 21], [67, 27]], 1.4);

	loop(s, ellipse(94, 32, 13.5, 17, 28), 1.4);
	loop(s, ellipse(95, 22, 3.4, 3.4, 12), 1.2);
	loop(s, [[94, 33], [99.5, 42], [88.5, 42]], 1.2);
	loop(s, box(84, 26, 90, 32), 1.2);
	loop(s, box(98, 31, 104, 37), 1.2);
	return finish(s, '0 0 112 60', [page, map], bandInk);
}

// Computed values: a pocket calculator.
function calculator(): string {
	const s = sheet(7361);
	const body = roundRect(15, 5, 45, 55, 4);
	const screen = box(19, 10, 41, 20);
	dab(s, screen, YELLOW);
	const screenInk = onAccent(s, () => {
		loop(s, screen, 1.1);
		draw(s, [[31, 13], [38, 13]], 1.2);
		draw(s, [[34, 16], [38, 16]], 1.2);
	});
	loop(s, body, 1.7);
	shade(s, [[42, 8], [45, 10], [45, 52], [42, 54]], -0.9, 1.6);
	for (let row = 0; row < 4; row++) for (let col = 0; col < 3; col++) loop(s, roundRect(19 + col * 8, 25 + row * 7, 24 + col * 8, 29.5 + row * 7, 1, 2), 0.9);
	return finish(s, '0 0 60 60', [body], screenInk);
}

// Functions that change the state: a pencil writing a line.
function pencil(): string {
	const s = sheet(7381);
	const shaft: P[] = [[16, 40], [44, 12], [51, 19], [23, 47]];
	const rubber: P[] = [[44, 12], [48, 8], [55, 15], [51, 19]];
	dab(s, rubber, PINK);
	const rubberInk = onAccent(s, () => loop(s, rubber, 1.2));
	loop(s, shaft, 1.5);
	draw(s, [[19.5, 43.5], [47.5, 15.5]], 0.8);
	const tip: P[] = [[16, 40], [23, 47], [11, 52]];
	loop(s, tip, 1.3);
	shade(s, [[16, 41], [22, 47], [12, 51]], 0.6, 1.4);
	draw(s, [[4, 56], [9, 53], [13, 56], [17, 54]], 1.1);
	return finish(s, '0 0 60 60', [shaft, tip], rubberInk);
}

// Another shared value: a smaller box, taped shut, with a tag.
function parcel(): string {
	const s = sheet(7401);
	const front = box(8, 24, 42, 52);
	const top: P[] = [[8, 24], [18, 14], [52, 14], [42, 24]];
	const side: P[] = [[42, 24], [52, 14], [52, 42], [42, 52]];
	loop(s, front, 1.6);
	loop(s, top, 1.4);
	loop(s, side, 1.4);
	shade(s, side, -0.9, 2);
	draw(s, [[25, 24], [35, 14]], 1.1);
	draw(s, [[25, 24], [25, 32]], 1.1);
	const tag: P[] = [[30, 34], [37, 31], [40, 38], [33, 41]];
	dab(s, tag, PINK);
	const tagInk = onAccent(s, () => loop(s, tag, 1));
	draw(s, [[31, 36], [26, 31]], 0.8);
	return finish(s, '0 0 60 60', [front, top, tag], tagInk);
}

// Elements: a button on the page, with the pointer on it.
function element(): string {
	const s = sheet(7421);
	const button = roundRect(5, 15, 47, 37, 5);
	loop(s, button, 1.6);
	shade(s, [[8, 37], [47, 37], [47, 33], [44, 40], [8, 40]], 0, 1.6);
	draw(s, [[14, 26], [32, 26]], 1.4);
	const arrow: P[] = [[34, 28], [34, 50], [39, 45], [43, 53], [46.5, 51.5], [42.5, 43.5], [49, 43]];
	loop(s, arrow, 1.3);
	return finish(s, '0 0 60 60', [button, arrow]);
}

const star = (cx: number, cy: number, outer: number, inner: number): P[] =>
	Array.from({ length: 10 }, (_, i) => {
		const a = ((-90 + i * 36) * Math.PI) / 180;
		const r = i % 2 ? inner : outer;
		return [cx + Math.cos(a) * r, cy + Math.sin(a) * r] as P;
	});

// Class instances: a star cookie beside the cutter that made it.
function cookie(): string {
	const s = sheet(7441);
	const cutter = star(19, 22, 15, 7);
	loop(s, cutter, 1.5);
	loop(s, star(19, 22, 12.5, 5.6), 0.9);
	const biscuit = star(41, 39, 15, 7.2);
	dab(s, biscuit, YELLOW);
	const crumbs = onAccent(s, () => {
		loop(s, biscuit, 1.4);
		for (const [x, y] of [[38, 35], [44, 37], [40, 43], [45, 44]] as P[]) dot(s, x, y, 1);
	});
	draw(s, [[24, 56], [58, 56]], 1);
	return finish(s, '0 0 60 60', [cutter], crumbs);
}

// storage(): a filing cabinet with two drawers.
function cabinet(): string {
	const s = sheet(7461);
	const body = box(14, 6, 44, 54);
	loop(s, body, 1.7);
	shade(s, [[44, 6], [49, 9], [49, 56], [44, 54]], -0.9, 1.8);
	for (const y of [9, 31]) {
		loop(s, box(17, y, 41, y + 20), 1.1);
		loop(s, box(24, y + 4, 34, y + 8), 0.9);
		draw(s, arc(29, y + 12, 4, 2, 0, 180, 6), 1.3);
	}
	draw(s, [[8, 56], [54, 56]], 1);
	return finish(s, '0 0 60 60', [body]);
}

write(name('box'), crate());
write(name('state'), stateSlate());
write(name('values'), values());
write(name('computed'), calculator());
write(name('function'), pencil());
write(name('shared'), parcel());
write(name('element'), element());
write(name('class'), cookie());
write(name('storage'), cabinet());
