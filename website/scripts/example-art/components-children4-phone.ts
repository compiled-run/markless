// One phone for the Components "put your own elements inside a component" take: the case and its lavender glass, the notch, the screen card each Screen sits on with its home bar and status icons, chat bubbles, four photos for the tiles, a song's album and play mark, and the arrows by the quiet "swipe" note.
import { YELLOW, PINK, arc, dot, draw, loop, shade, sheet, write } from './kit.ts';
import type { P } from '../../components/figures/ink/ink.ts';
import { pathOf } from '../../components/figures/ink/ink.ts';
import { ellipse, roundRect } from '../../components/figures/ink/desk.ts';
import { BLUE, GREEN, DARK, box, finish, onAccent } from './computed-chain-kit.ts';
import { PAPER, move, tint } from './components-callback3-kit.ts';

const CASE = '#d6dbe2';
const GLASS = '#d9cdee';
const SKY = '#cfe3f2';
const SAND = '#f2dca6';

// The phone, 120 x 240: the case with its side buttons, and the glass from (8, 6) to (112, 234).
function phone(): string {
	const s = sheet(6101);
	const body = roundRect(3, 1, 117, 239, 19, 8);
	const glass = roundRect(8, 6, 112, 234, 14, 7);
	const buttons = [box(0.8, 50, 3, 62), box(0.8, 68, 3, 88), box(117, 60, 119.2, 88)];
	for (const b of buttons) tint(s, b, CASE);
	s.wash += `<path fill="${CASE}" opacity=".85" fill-rule="evenodd" d="${pathOf(body, true)}${pathOf(glass, true)}"/>`;
	tint(s, glass, GLASS);
	const marks = onAccent(s, () => {
		for (const b of buttons) loop(s, b, 0.9);
		loop(s, body, 1.8);
		loop(s, glass, 1.1);
		shade(s, [[112.6, 14], [116.4, 18], [116.4, 224], [112.6, 228]], -0.9, 2);
	});
	return finish(s, '0 0 120 240', [body, ...buttons], marks);
}

// The notch, 32 x 9: dark in both themes.
function notch(): string {
	const s = sheet(6201);
	const shape: P[] = [[0, 0], [32, 0], [29, 2], ...arc(25, 4.5, 4, 4.5, 0, 90, 5), ...arc(7, 4.5, 4, 4.5, 90, 180, 5), [3, 2]];
	tint(s, shape, DARK);
	tint(s, ellipse(22, 4, 1.6, 1.6, 10), '#4d5866');
	return finish(s, '0 0 32 9', [], onAccent(s, () => loop(s, shape, 0.6)));
}

// The paper card one screen sits on, 80 x 186, and the home bar along its foot, 30 x 3.
function card(): string {
	const s = sheet(6301);
	const shape = roundRect(1, 1, 79, 185, 10, 6);
	tint(s, shape, PAPER);
	return finish(s, '0 0 80 186', [shape], onAccent(s, () => loop(s, shape, 1.1)));
}

function homeBar(): string {
	const s = sheet(6401);
	const bar = roundRect(0.5, 0.3, 29.5, 2.7, 1.2, 3);
	tint(s, bar, DARK);
	return finish(s, '0 0 30 3', [], onAccent(s, () => loop(s, bar, 0.4)));
}

// Signal bars, wifi and battery, 24 x 7.
function status(): string {
	const s = sheet(6501);
	const marks = onAccent(s, () => {
		for (let i = 0; i < 4; i++) s.ink += pathOf(box(i * 2.2, 6 - (i + 1) * 1.4, i * 2.2 + 1.4, 6.4), true);
		for (const r of [2, 3.6, 5.2]) draw(s, arc(13, 6.4, r, r, 225, 315, 6), 0.7);
		loop(s, roundRect(17, 1.4, 23, 6, 1, 2), 0.6);
		s.ink += pathOf(box(18, 2.4, 21.6, 5), true);
	});
	return finish(s, '0 0 24 7', [], marks);
}

// A chat bubble, 100 x 40, the tail at the bottom left for theirs and the bottom right for mine.
function bubble(mine: boolean): string {
	const s = sheet(mine ? 6611 : 6601);
	const shape = roundRect(2, 2, 98, 33, 9, 5);
	const tail: P[] = mine ? [[80, 32], [94, 39], [90, 30]] : [[20, 32], [6, 39], [10, 30]];
	tint(s, shape, mine ? BLUE : '#ebe7df');
	tint(s, tail, mine ? BLUE : '#ebe7df');
	const marks = onAccent(s, () => {
		loop(s, shape, 1);
		draw(s, mine ? [[82, 33], [94, 39], [90, 31]] : [[18, 33], [6, 39], [10, 31]], 1);
	});
	return finish(s, '0 0 100 40', [], marks).replace('<svg ', '<svg preserveAspectRatio="none" ');
}

// Four photos side by side, each 40 x 40 with its white border: the beach, a cat, the hills, a birthday cake.
function photos(): string {
	const s = sheet(6701);
	const marks: string[] = [];
	const frame = (x: number, sky: string) => {
		const outer = box(x + 1, 1, x + 39, 39);
		const inner = box(x + 3.5, 3.5, x + 36.5, 36.5);
		tint(s, outer, PAPER);
		tint(s, inner, sky);
		return [outer, inner];
	};
	const at = (x: number) => (pts: P[]) => move(pts, [x, 0]);

	const [o0, i0] = frame(0, SKY);
	const sea: P[] = [[3.5, 22], [36.5, 22], [36.5, 28], [3.5, 28]];
	const sand: P[] = [[3.5, 28], [36.5, 26], [36.5, 36.5], [3.5, 36.5]];
	tint(s, sea, BLUE);
	tint(s, sand, SAND);
	tint(s, ellipse(28, 12, 4.5, 4.5, 14), YELLOW);
	marks.push(onAccent(s, () => {
		loop(s, o0!, 0.8);
		loop(s, i0!, 0.6);
		draw(s, [[3.5, 22], [36.5, 22]], 0.7);
		draw(s, [[3.5, 28], [36.5, 26]], 0.7);
		loop(s, ellipse(28, 12, 4.5, 4.5, 14), 0.7);
		draw(s, [[10, 30], [10, 18], [6, 16]], 0.8);
		draw(s, [[10, 18], [14, 15]], 0.8);
		draw(s, [[10, 18], [7, 20]], 0.6);
	}));

	const c = at(40);
	const [o1, i1] = frame(40, '#f6d6c4');
	const head = ellipse(20, 23, 9, 8, 22);
	const ears: P[][] = [[[12, 19], [13, 10], [18, 16]], [[28, 19], [27, 10], [22, 16]]];
	tint(s, c(head), '#f2c14e');
	for (const ear of ears) tint(s, c(ear), '#f2c14e');
	marks.push(onAccent(s, () => {
		loop(s, o1!, 0.8);
		loop(s, i1!, 0.6);
		for (const ear of ears) loop(s, c(ear), 0.8);
		loop(s, c(head), 0.9);
		dot(s, 56.5, 22, 1);
		dot(s, 63.5, 22, 1);
		draw(s, c([[19, 26], [20, 27], [21, 26]]), 0.6);
		for (const side of [-1, 1]) for (const dy of [-1, 1]) draw(s, c([[20 + side * 4, 26], [20 + side * 9, 26 + dy * 1.5]]), 0.4);
	}));

	const h = at(80);
	const [o2, i2] = frame(80, '#e8e0f4');
	const far: P[] = [[3.5, 26], [14, 14], [22, 22], [30, 12], [36.5, 20], [36.5, 36.5], [3.5, 36.5]];
	const near: P[] = [[3.5, 30], [18, 24], [36.5, 30], [36.5, 36.5], [3.5, 36.5]];
	tint(s, h(far), BLUE);
	tint(s, h(near), GREEN);
	marks.push(onAccent(s, () => {
		loop(s, o2!, 0.8);
		loop(s, i2!, 0.6);
		draw(s, h(far.slice(0, 5)), 0.8);
		draw(s, h(near.slice(0, 3)), 0.8);
		draw(s, h([[13, 15.5], [14, 14], [16, 16]]), 0.6);
	}));

	const k = at(120);
	const [o3, i3] = frame(120, '#fbe3ea');
	const cake = box(9, 21, 31, 33);
	const icing: P[] = [[9, 21], [31, 21], [31, 24], [27, 26], [24, 23.5], [20, 26.5], [16, 23.5], [12, 26], [9, 24]];
	tint(s, k(cake), SAND);
	tint(s, k(icing), PINK);
	marks.push(onAccent(s, () => {
		loop(s, o3!, 0.8);
		loop(s, i3!, 0.6);
		loop(s, k(cake), 0.9);
		loop(s, k(icing), 0.7);
		draw(s, k([[6, 33], [34, 33]]), 0.9);
		for (const x of [15, 20, 25]) {
			draw(s, k([[x, 21], [x, 15]]), 0.9);
			const flame: P[] = [[x, 10.5], [x + 1.3, 13], [x, 14.2], [x - 1.3, 13]];
			tint(s, k(flame), '#ffb347');
			loop(s, k(flame), 0.5);
		}
	}));
	return finish(s, '0 0 160 40', [], marks.join(''));
}

// A song's album, 12 x 12: a record on a pink sleeve.
function album(): string {
	const s = sheet(6801);
	const sleeve = box(0.5, 0.5, 11.5, 11.5);
	tint(s, sleeve, PINK);
	tint(s, ellipse(6, 6, 4.2, 4.2, 14), DARK);
	tint(s, ellipse(6, 6, 1.4, 1.4, 8), YELLOW);
	return finish(s, '0 0 12 12', [], onAccent(s, () => loop(s, sleeve, 0.6)));
}

// The play mark at the end of a song, 8 x 8.
function play(): string {
	const s = sheet(6901);
	const tri: P[] = [[1.5, 1], [7, 4], [1.5, 7]];
	return finish(s, '0 0 8 8', [], onAccent(s, () => {
		s.ink += pathOf(tri, true);
	}));
}

// Two little pencil arrows pointing apart, 16 x 6, beside the "swipe" note.
function arrows(): string {
	const s = sheet(7001);
	for (const [x, dir] of [[1, 1], [15, -1]] as [number, number][]) {
		draw(s, [[x, 3], [x + dir * 5.5, 3]], 0.6);
		draw(s, [[x + dir * 2.4, 1.3], [x, 3], [x + dir * 2.4, 4.7]], 0.6);
	}
	const out = finish(s, '0 0 16 6', []);
	return out.replace('.i{fill:#2d2a24}', '.i{fill:#8a8478}').replace('.i{fill:#ebe2cc}', '.i{fill:#9d9688}');
}

write('components-phone-case', phone());
write('components-phone-notch', notch());
write('components-phone-card', card());
write('components-phone-home-bar', homeBar());
write('components-phone-status', status());
write('components-phone-theirs', bubble(false));
write('components-phone-mine', bubble(true));
write('components-phone-photos', photos());
write('components-phone-album', album());
write('components-phone-play', play());
write('components-phone-arrows', arrows());
