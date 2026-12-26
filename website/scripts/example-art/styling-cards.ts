// The two cards for the Styling "two files can use the same class name" playground: an ink frame and shadow drawn round a card's own colour, a potter's portrait in a round photo, and a speckled mug on a saucer.
import { dab, dot, draw, loop, shade, sheet, svg, write } from './kit.ts';
import type { Sheet } from './kit.ts';
import { pathOf } from '../../components/figures/ink/ink.ts';
import type { P } from '../../components/figures/ink/ink.ts';
import { ellipse, roundRect } from '../../components/figures/ink/desk.ts';
import { curve } from '../../components/figures/conditionals2/pen.ts';

const DARK = '#2d2a24';
const PAPER = '#fbf6ea';
const SKIN = '#f0c9a4';
const CLAY = '#e9dcc4';
const GLAZE = '#7fa7a0';

/** Everything on the sheet in one fixed dark ink, for drawings that sit on the reader's own card colour in both themes. */
function fixed(s: Sheet, view: string, under = ''): string {
	return (
		`<svg xmlns="http://www.w3.org/2000/svg" viewBox="${view}">` +
		`${under}${s.wash}<path fill="none" stroke="${DARK}" stroke-width=".7" stroke-linecap="round" opacity=".7" d="${s.hatch}"/>` +
		`<path fill="${DARK}" d="${s.ink}"/></svg>`
	);
}

const fill = (pts: P[], colour: string) => `<path fill="${colour}" d="${pathOf(pts, true)}"/>`;

// The card is 100 x 60 inside a 107 x 72 frame, matching style.css's inset; the frame stretches with the card.
function frame(): string {
	const s = sheet(9601);
	const card = roundRect(3, 4, 103, 64, 4);
	loop(s, card, 1.1);
	shade(s, [[103, 9], [106, 11], [106, 71], [8, 71], [6, 64], [103, 64]], -0.9, 1.6);
	return svg(s, '0 0 107 72').replace('<svg ', '<svg preserveAspectRatio="none" ');
}

// A potter in a round photo: a bob with a fringe, round glasses, a smile, an apron strap and a clay smudge on her cheek.
function juno(): string {
	const s = sheet(9701);
	const [cx, cy, r] = [60, 60, 54];
	const photo = ellipse(cx, cy, r, r, 60);
	const face = ellipse(cx, cy - 8, 17, 21, 36);
	const hair: P[] = curve([[cx - 27, cy + 12], [cx - 28, cy - 16], [cx - 17, cy - 36], [cx, cy - 41], [cx + 17, cy - 36], [cx + 28, cy - 16], [cx + 27, cy + 12], [cx + 18, cy + 11], [cx + 17, cy - 19], [cx + 5, cy - 26], [cx - 10, cy - 19], [cx - 17, cy - 17], [cx - 18, cy + 11], [cx - 27, cy + 12]], 4);
	const edge = (y: number) => Math.sqrt(r * r - (y - cy) ** 2) - 1;
	const top: P[] = [[cx - edge(cy + 46), cy + 46], ...curve([[cx - 30, cy + 24], [cx - 10, cy + 17], [cx + 10, cy + 17], [cx + 30, cy + 24]], 4), [cx + edge(cy + 46), cy + 46]];
	const low = Array.from({ length: 13 }, (_, k): P => {
		const a = Math.asin(46 / r) + ((Math.PI - 2 * Math.asin(46 / r)) * k) / 12;
		return [cx + Math.cos(a) * (r - 2), cy + Math.sin(a) * (r - 2)];
	});
	const body: P[] = [...top, ...low];
	const neck: P[] = [[cx - 7, cy + 10], [cx + 7, cy + 10], [cx + 8, cy + 19], [cx - 8, cy + 19]];
	dab(s, body, GLAZE);
	dab(s, ellipse(cx + 9, cy + 2, 3.5, 2.2, 10), '#c98f6e');
	const under = fill(photo, PAPER) + fill(neck, SKIN) + fill(face, SKIN);
	loop(s, photo, 1.5);
	loop(s, face, 1.1);
	draw(s, top, 1.2);
	draw(s, [[cx - 7, cy + 11], [cx - 7, cy + 18]], 0.9);
	draw(s, [[cx + 7, cy + 11], [cx + 7, cy + 18]], 0.9);
	for (const x of [cx - 7, cx + 7]) loop(s, ellipse(x, cy - 9, 5.6, 5, 16), 0.9);
	draw(s, [[cx - 1.5, cy - 9.5], [cx + 1.5, cy - 9.5]], 0.8);
	for (const x of [cx - 7, cx + 7]) dot(s, x, cy - 9, 1.2);
	draw(s, curve([[cx - 6, cy + 2], [cx, cy + 5], [cx + 6, cy + 2]], 3), 0.9);
	draw(s, [[cx - 16, cy + 20], [cx - 12, cy + 46]], 1);
	draw(s, [[cx + 16, cy + 20], [cx + 12, cy + 46]], 1);
	s.ink += pathOf(hair, true);
	shade(s, [[cx + 18, cy + 21], [cx + 32, cy + 26], [cx + 38, cy + 34], [cx + 30, cy + 44], [cx + 18, cy + 47]], 1.1, 2);
	return fixed(s, '0 0 120 120', under);
}

// A speckled clay mug with a glazed band, its handle to the right, on a saucer, with a curl of steam.
function mug(): string {
	const s = sheet(9801);
	const [x0, x1, top, bottom] = [34, 82, 46, 100];
	const body: P[] = curve([[x0, top], [x0 + 1, (top + bottom) / 2], [x0 + 5, bottom - 4], [x0 + 12, bottom], [x1 - 12, bottom], [x1 - 5, bottom - 4], [x1 - 1, (top + bottom) / 2], [x1, top]], 4);
	const band: P[] = [[x0 + 0.5, top + 6], [x1 - 0.5, top + 6], [x1 - 0.8, top + 16], [x0 + 0.8, top + 16]];
	const rim = ellipse((x0 + x1) / 2, top, (x1 - x0) / 2, 5, 32);
	const handle: P[] = curve([[x1 - 1, top + 10], [x1 + 15, top + 9], [x1 + 18, top + 25], [x1 + 8, top + 40], [x1 - 3, top + 42]], 5);
	const hole: P[] = curve([[x1 - 1, top + 17], [x1 + 8, top + 17], [x1 + 10, top + 26], [x1 + 4, top + 33], [x1 - 2, top + 34]], 4);
	const saucer = ellipse(60, bottom + 3, 44, 8, 40);
	const under = fill(saucer, PAPER) + fill([...body, [x1, top]], CLAY) + fill(rim, '#5b4a3a');
	dab(s, band, GLAZE);
	loop(s, saucer, 1.3);
	draw(s, curve([[24, bottom + 4], [60, bottom + 8], [96, bottom + 4]], 6), 0.7);
	draw(s, body, 1.4);
	loop(s, rim, 1.2);
	draw(s, handle, 1.3);
	draw(s, hole, 1);
	draw(s, [band[0] as P, band[1] as P], 0.6);
	draw(s, [band[3] as P, band[2] as P], 0.6);
	for (let k = 0; k < 22; k++) dot(s, x0 + 6 + ((k * 23) % 38), top + 20 + ((k * 17) % 30), 0.6 + (k % 3) * 0.25);
	draw(s, curve([[58, 38], [53, 30], [60, 22], [54, 12]], 5), 0.9);
	draw(s, curve([[67, 36], [63, 29], [68, 22]], 4), 0.7);
	shade(s, [[x1 - 14, top + 18], [x1 - 1, top + 16], [x1 - 3, bottom - 4], [x1 - 14, bottom - 2]], 1.3, 2);
	return fixed(s, '0 0 120 120', under);
}

write('st-cards-frame', frame());
write('st-cards-juno', juno());
write('st-cards-mug', mug());
