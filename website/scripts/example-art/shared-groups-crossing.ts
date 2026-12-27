// Two crossings, for the Shared "give each group its own copy" take: a corner on Main St with its crosswalk, the signal for cars, the walk signal across the road, the push button on the pole, and the people who cross.
import { PINK, YELLOW, arc, dab, dot, draw, loop, shade, sheet, write } from './kit.ts';
import type { Sheet } from './kit.ts';
import { pathOf } from '../../components/figures/ink/ink.ts';
import type { P } from '../../components/figures/ink/ink.ts';
import { ellipse, roundRect } from '../../components/figures/ink/desk.ts';
import { BLUE, GREEN, RED, box, finish, onAccent } from './computed-chain-kit.ts';

// The corner is drawn 200 x 150: far shops to y 50, far kerb at 61, the road to 112, our pavement below.
const VIEW = '0 0 200 150';
const CREAM = '#fbf6ea';
const ORANGE = '#f4a259';
const HOUSING = '#4a443c';
const SIGNAL_YELLOW = '#e9c24a';
const DENIM = '#5d6378';
const BLADE = '#2f6b4a';

// A flat fill with no wash wobble, for paint on the road and small parts.
const fill = (s: Sheet, pts: P[], colour: string) => void (s.wash += `<path fill="${colour}" d="${pathOf(pts, true)}"/>`);

// The crosswalk's edges: at y 112 it runs x 72 to 128, at y 62 x 78 to 122.
const walkEdge = (y: number): [number, number] => {
	const t = (112 - y) / 50;
	return [72 + 6 * t, 128 - 6 * t];
};

function street(): string {
	const s = sheet(8101);
	const road = box(-2, 62, 202, 112);
	const marks: string[] = [];

	// The far side: a deli with a striped awning, then a laundromat.
	draw(s, [[-2, 8], [92, 8]], 1.2);
	loop(s, box(-2, 2, 92, 52), 1.6);
	loop(s, box(92, 4, 202, 52), 1.6);
	for (const x of [8, 34, 60]) {
		loop(s, box(x, 12, x + 18, 24), 1.2);
		draw(s, [[x + 9, 12], [x + 9, 24]], 0.7);
	}
	const awning: P[][] = [];
	for (let i = 0; i < 8; i++) awning.push([[4 + i * 10.5, 27], [14.5 + i * 10.5, 27], [14.5 + i * 10.5, 33], ...arc(9.25 + i * 10.5, 33, 5.25, 2.6, 0, 180, 5)]);
	awning.forEach((stripe, i) => i % 2 === 0 && dab(s, stripe, PINK));
	marks.push(
		onAccent(s, () => {
			draw(s, [[4, 27], [88, 27]], 1.2);
			awning.forEach((stripe) => draw(s, stripe.slice(2), 0.9));
		}),
	);
	loop(s, box(8, 36, 56, 50), 1.3);
	loop(s, box(62, 32, 82, 52), 1.3);
	dot(s, 79, 43, 0.9);
	for (const [x, y] of [[18, 46], [28, 46], [40, 46]] as P[]) loop(s, ellipse(x, y, 3.6, 2.6, 10), 0.8);
	shade(s, box(8, 36, 56, 44), 0.9, 4);
	// The laundromat: a row of round washer doors in its window.
	loop(s, box(100, 16, 194, 48), 1.4);
	for (const x of [112, 130, 148, 166, 184]) {
		loop(s, ellipse(x, 36, 6, 6, 18), 1.1);
		loop(s, ellipse(x, 36, 3.6, 3.6, 12), 0.7);
		draw(s, [[x - 7, 27], [x + 7, 27]], 0.6);
	}
	shade(s, box(100, 16, 194, 24), 0.9, 3.4);
	draw(s, [[96, 10], [198, 10]], 0.9);

	// Pavements and kerbs, with the yellow bumps where the kerb drops to the road.
	loop(s, box(-2, 52, 202, 61), 1.2);
	draw(s, [[-2, 62], [202, 62]], 1.5);
	draw(s, [[-2, 112], [202, 112]], 1.6);
	draw(s, [[-2, 115], [202, 115]], 1);
	for (const x of [30, 168]) draw(s, [[x, 115], [x - 6, 150]], 0.7);
	const pads = [box(80, 55, 120, 60.5), box(76, 115.6, 124, 122)];
	for (const pad of pads) dab(s, pad, YELLOW);
	marks.push(
		onAccent(s, () => {
			for (const pad of pads) loop(s, pad, 0.8);
			for (let x = 83; x < 119; x += 4) for (const y of [57, 59.2]) dot(s, x, y, 0.45);
			for (let x = 79; x < 123; x += 4.4) for (const y of [117.4, 120.2]) dot(s, x, y, 0.6);
		}),
	);

	// The road: the crosswalk's bars, the double yellow centre line and a stop line before the crossing in each lane.
	const bars: P[][] = [[64, 68], [72, 76.4], [80.4, 85], [89, 93.6], [97.6, 102.4], [106.4, 111.4]].map(([y0, y1]) => {
		const [a0, b0] = walkEdge(y0);
		const [a1, b1] = walkEdge(y1);
		return [[a0, y0], [b0, y0], [b1, y1], [a1, y1]];
	});
	for (const bar of bars) fill(s, bar, CREAM);
	const centre = [box(-2, 85.6, 70, 86.8), box(-2, 88, 70, 89.2), box(130, 85.6, 202, 86.8), box(130, 88, 202, 89.2)];
	for (const line of centre) fill(s, line, SIGNAL_YELLOW);
	const stops = [box(60, 90.4, 63, 111), box(137, 63, 140, 84.4)];
	for (const line of stops) fill(s, line, CREAM);
	marks.push(onAccent(s, () => bars.forEach((bar) => loop(s, bar, 0.6))));
	for (const [x, y] of [[20, 70], [44, 100], [160, 74], [184, 104], [150, 96]] as P[]) draw(s, [[x, y], [x + 3, y + 0.4]], 0.5);

	// The far pole, holding the walk signal that faces us.
	loop(s, box(56, 18, 59, 61), 1.2);
	const head = roundRect(59, 18, 79, 39, 1.6);
	dab(s, head, HOUSING);
	marks.push(onAccent(s, () => loop(s, head, 1.1)));
	draw(s, [[61, 18], [61, 16], [77, 16], [77, 18]], 0.9);

	// Our pole: the street name blades on top, the signal for cars, the push button and its sign.
	const pole = box(150, 14, 154, 146);
	// The pole runs behind the sign and the button housing, so it is drawn above and below them.
	for (const [y0, y1] of [[14, 84], [125, 146]]) {
		draw(s, [[150, y0], [150, y1]], 1.4);
		draw(s, [[154, y0], [154, y1]], 1.4);
		shade(s, box(152, y0 + 1, 154, y1 - 1), -0.9, 1.6);
	}
	loop(s, ellipse(152, 146, 5, 1.6, 12), 1.1);
	const blade = roundRect(120, 1, 184, 14, 1.6);
	const signal = roundRect(132, 16, 146, 52, 2);
	const side: P[] = [[146, 18], [149.6, 19.6], [149.6, 50.4], [146, 50]];
	const lenses = [22, 34, 46].map((y) => ellipse(139, y, 4.6, 4.8, 18));
	const plate = box(141, 84, 163, 100);
	const housing = roundRect(143, 101, 161, 125, 2);
	const knob = ellipse(152, 114, 6.2, 6.2, 24);
	// Solid fills over the street's lines, since the pole's parts stand in front of the shops and the kerb.
	const solid: [P[], string][] = [[blade, BLADE], [signal, SIGNAL_YELLOW], [side, SIGNAL_YELLOW], ...lenses.map((lens): [P[], string] => [lens, HOUSING]), [plate, CREAM], [housing, SIGNAL_YELLOW], [knob, '#b9bec2']];
	marks.push(solid.map(([pts, colour]) => `<path fill="${colour}" d="${pathOf(pts, true)}"/>`).join(''));
	marks.push(
		onAccent(s, () => {
			loop(s, blade, 1);
			loop(s, signal, 1.2);
			loop(s, side, 1);
			shade(s, side, -0.9, 1.5);
			for (const [i, lens] of lenses.entries()) {
				loop(s, lens, 0.9);
				draw(s, arc(139, 22 + i * 12, 6, 5.6, 195, 345, 8), 1.1);
			}
			draw(s, [[149.6, 26], [150, 26]], 1.2);
			draw(s, [[149.6, 44], [150, 44]], 1.2);
			loop(s, plate, 1);
			// The plate: a walking figure and an arrow along the crosswalk.
			loop(s, ellipse(147, 87.6, 1.4, 1.4, 8), 0.6);
			draw(s, [[147, 89], [146.4, 93], [144.6, 97]], 0.8);
			draw(s, [[146.4, 93], [148.4, 97]], 0.8);
			draw(s, [[144.4, 91], [147, 89.6], [149.2, 92]], 0.7);
			draw(s, [[156, 98], [156, 87]], 1);
			draw(s, [[153.4, 89.6], [156, 86.6], [158.6, 89.6]], 1);
			loop(s, housing, 1.2);
			loop(s, knob, 1.1);
			// The raised arrow on the button, pointing across the road.
			draw(s, [[152, 118], [152, 110.4]], 1.1);
			draw(s, [[149.4, 112.8], [152, 110.2], [154.6, 112.8]], 1.1);
			dot(s, 155, 121.4, 0.7);
		}),
	);
	const out = finish(s, VIEW, [box(-2, -2, 202, 61), box(-2, 112, 202, 152), pole], marks.join(''));
	const asphalt = `<path class="road" d="${pathOf(road, true)}"/>`;
	return out.replace('<style>', '<style>.road{fill:#b3ada1}@media(prefers-color-scheme:dark){.road{fill:#1f1e1b}}').replace(/(<\/style>)(?!.*<\/style>)/s, `$1${asphalt}`);
}

// Three frames across 600: the car signal showing green, yellow, then red.
function carLight(): string {
	const s = sheet(8201);
	const marks: string[] = [];
	for (const [frame, colour] of [GREEN, SIGNAL_YELLOW, RED].entries()) {
		const y = [46, 34, 22][frame];
		const lit = ellipse(139 + frame * 200, y, 4.4, 4.6, 18);
		fill(s, lit, colour);
		marks.push(
			onAccent(s, () => {
				loop(s, lit, 0.9);
				draw(s, arc(137.6 + frame * 200, y - 1.4, 2, 1.8, 190, 290, 5), 0.6);
			}),
		);
	}
	return finish(s, '0 0 600 150', [], marks.join(''));
}

// The walk signal's lens at (69, 28.5): the raised hand, the walking person, then the hand off between flashes.
function walkSignal(): string {
	const s = sheet(8301);
	const marks: string[] = [];
	const hand = (x: number): P[] => [[x - 3.6, 34], [x - 4.4, 28], [x - 3.6, 26.6], [x - 2.6, 28.6], [x - 2.6, 22.6], [x - 1.4, 22], [x - 0.6, 26], [x - 0.4, 21.4], [x + 0.8, 21.4], [x + 1, 26], [x + 1.8, 22.2], [x + 3, 22.8], [x + 2.6, 27], [x + 3.6, 24.6], [x + 4.4, 25.2], [x + 3.4, 34]];
	for (const frame of [0, 1, 2]) {
		const x = 69 + frame * 200;
		if (frame === 1) {
			const body: P[] = [[x - 0.4, 25], [x + 1.6, 25.6], [x + 1.6, 30], [x + 3.4, 35.4], [x + 1.6, 35.8], [x + 0.2, 31.4], [x - 1.4, 35.8], [x - 3.2, 35.4], [x - 0.8, 30]];
			const head = ellipse(x + 0.6, 22.6, 1.6, 1.7, 10);
			const arms: P[] = [[x - 3, 29.4], [x - 0.4, 25.6], [x + 1.6, 25.6], [x + 3.8, 29], [x + 3, 29.6], [x + 1.2, 27.6], [x - 0.6, 27.6], [x - 2.2, 30]];
			for (const part of [body, head, arms]) fill(s, part, CREAM);
		} else fill(s, hand(x), frame === 0 ? ORANGE : '#6b6157');
	}
	return finish(s, '0 0 600 150', [], marks.join(''));
}

interface Look {
	seed: number;
	skin: string;
	top: string;
	legs: string;
	head: 'twists' | 'turban';
	bag: 'tote' | 'backpack';
}

// 30 x 56, standing, the feet at the bottom: frame 0 faces us, frame 1 (from x 30) shows the back.
function walker(look: Look): string {
	const s = sheet(look.seed);
	const marks: string[] = [];
	for (const back of [false, true]) {
		const o = back ? 30 : 0;
		const at = (pts: P[]) => pts.map(([x, y]) => [x + o, y] as P);
		const head = at(ellipse(15, 10, 5.6, 6.6, 22));
		const neck = at(box(13.4, 15.6, 16.6, 19));
		const coat = look.head === 'twists'
			? at([[9.4, 19.4], [20.6, 19.4], [22.6, 26], [23.4, 44], [6.6, 44], [7.4, 26]])
			: at([[8.6, 19.4], [21.4, 19.4], [22.4, 26], [21.4, 37.6], [8.6, 37.6], [7.6, 26]]);
		const legs = look.head === 'twists'
			? [at(box(11, 44, 13.8, 53)), at(box(16.2, 44, 19, 53))]
			: [at([[9.4, 37.4], [14.6, 37.4], [14.2, 53], [10.4, 53]]), at([[15.4, 37.4], [20.6, 37.4], [19.6, 53], [15.8, 53]])];
		const shoes = [at(roundRect(9.4, 52.4, 14.6, 56, 1.2)), at(roundRect(15.4, 52.4, 20.6, 56, 1.2))];
		const arms = [at([[7.4, 20.6], [9.6, 21], [8.6, 34], [6, 34]]), at([[20.4, 21], [22.6, 20.6], [24, 34], [21.4, 34]])];
		const hands = [at(ellipse(7.2, 35.4, 1.8, 2, 8)), at(ellipse(22.8, 35.4, 1.8, 2, 8))];
		const parts: [P[], string][] = [
			...legs.map((leg): [P[], string] => [leg, look.head === 'twists' ? look.skin : look.legs]),
			...shoes.map((shoe): [P[], string] => [shoe, HOUSING]),
			[coat, look.top],
			...arms.map((arm): [P[], string] => [arm, look.top]),
			...hands.map((hand): [P[], string] => [hand, look.skin]),
			[neck, look.skin],
			[head, look.skin],
		];
		// What goes on the head and the bag, in front of the body.
		let wrap: P[] = [];
		if (look.head === 'turban') wrap = at([[8.8, 9.4], [9.4, 4.4], [12.6, 1.2], [17.4, 0.8], [21, 3.6], [21.4, 9.4], [15, 6.4]]);
		if (look.head === 'turban') parts.push([wrap, ORANGE]);
		const bag = look.bag === 'tote' ? at(roundRect(back ? 3 : 20.4, 27, back ? 9.6 : 27, 37, 1.4)) : at(roundRect(9.4, 21.6, 20.6, 33.4, 2.4));
		if (look.bag === 'tote' || back) parts.push([bag, look.bag === 'tote' ? YELLOW : PINK]);
		for (const [pts, colour] of parts) dab(s, pts, colour);
		// Dark shoes take the page's own ink, so the feet still show on a dark pavement.
		for (const shoe of shoes) loop(s, shoe, 0.8);
		marks.push(
			onAccent(s, () => {
				for (const [pts] of parts) if (!shoes.includes(pts)) loop(s, pts, 0.8);
				if (look.head === 'twists')
					for (let i = 0; i < 9; i++) {
						const a = ((190 + i * 20) * Math.PI) / 180;
						const [x0, y0] = [15 + o + Math.cos(a) * 5.2, 9 + Math.sin(a) * 6.2];
						const out = Math.cos(a) * 1.6;
						draw(s, [[x0, y0], [x0 + out, y0 + 2.4], [x0 + out * 1.4, y0 + 4.6]], 0.9);
					}
				if (look.head === 'turban') {
					draw(s, at([[10, 7], [15, 3.4], [20.4, 6.4]]), 0.5);
					draw(s, at([[9.6, 4.8], [15.6, 1.8]]), 0.5);
				}
				if (look.bag === 'tote') draw(s, at(back ? [[4.6, 27], [8.4, 20.6], [9.4, 22]] : [[21.6, 27], [20.4, 21], [22, 20.6], [25.6, 27]]), 0.6);
				if (look.bag === 'backpack' && !back) {
					draw(s, at([[11, 19.6], [11.4, 31]]), 0.8);
					draw(s, at([[19, 19.6], [18.6, 31]]), 0.8);
				}
				if (!back) {
					dot(s, 13 + o, 10.4, 0.6);
					dot(s, 17 + o, 10.4, 0.6);
					draw(s, at([[13.4, 13.4], [15, 14], [16.6, 13.4]]), 0.6);
					if (look.head === 'turban') {
						const beard = at([...arc(15, 11, 5.6, 6.8, 10, 170, 10), [14.4, 15.4], [15.6, 15.4]]);
						shade(s, at([[9.6, 12], [20.4, 12], [19, 17], [15, 18.6], [11, 17]]), 0.7, 1);
						draw(s, beard.slice(0, 11), 0.6);
					}
				} else if (look.head === 'turban') shade(s, at([[10.6, 13], [19.4, 13], [18, 16.6], [12, 16.6]]), 0.7, 1.2);
				if (look.head === 'twists') draw(s, at([[15, 20], [15, 43]]), 0.5);
			}),
		);
	}
	return finish(s, '0 0 60 56', [], marks.join(''));
}

// 88 x 34: what the push button says, its short tail pointing down to the button's sign.
function voice(): string {
	const s = sheet(8501);
	const body = roundRect(1.5, 1.5, 86.5, 27, 6);
	// One line round the bubble and down the tail, open where the tail leaves the body.
	const rim: P[] = [[35.5, 27], ...arc(7.5, 21, 6, 6, 90, 180, 4), ...arc(7.5, 7.5, 6, 6, 180, 270, 4), ...arc(80.5, 7.5, 6, 6, 270, 360, 4), ...arc(80.5, 21, 6, 6, 0, 90, 4), [44.5, 27], [40, 33], [35.5, 27]];
	draw(s, rim, 1.3);
	return finish(s, '0 0 88 34', [body, [[44.5, 26], [40, 33], [35.5, 26]]]);
}

write('sh-crossing-street', street());
write('sh-crossing-voice', voice());
write('sh-crossing-cars', carLight());
write('sh-crossing-walk', walkSignal());
write('sh-crossing-ngozi', walker({ seed: 8401, skin: '#5e3a26', top: GREEN, legs: DENIM, head: 'twists', bag: 'tote' }));
write('sh-crossing-arjun', walker({ seed: 8411, skin: '#b07a52', top: BLUE, legs: DENIM, head: 'turban', bag: 'backpack' }));
