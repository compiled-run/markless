// Her to-do list, for the Elements "label" study-stream take: over her shoulder at the desk, the big window at dusk with the ginger cat on the sill, the lamp, her textbook, and her spiral notebook open in front, ruled for three lines. The cat, the book and the lamp's light are their own layers so the page can change them.
import { YELLOW, arc, dab, dot, draw, loop, shade, sheet, write } from './kit.ts';
import type { Sheet } from './kit.ts';
import { wash } from '../../components/figures/ink/ink.ts';
import type { P } from '../../components/figures/ink/ink.ts';
import { finish, onAccent } from './computed-chain-kit.ts';
import { letter } from './elements-label-kit.ts';
import { CUPS, GINGER, HAIR, SCARF, SWEATER, box, ellipse, glowAt, hangingPlant, lamp, place, roundRect, sillAt, sleepingCat, smooth, windowAt } from './elements-label2-room.ts';

// The drawing is 240 x 210. Window x 50 to 170, y 4 to 84, the sill's top at y 84; the desk's back edge at y 90. The notebook's page runs x 26 to 182, y 118 to 208, ruled at y 137, 155, 173 and 191; its margin is at x 48. The cat sleeps at (94, 84) and its bowl goes beside it. The lamp stands at (14, 112); the textbook lies at x 124 to 178.
export const VIEW = '0 0 240 210';
const SILL = 84;
const DESK = 90;
const PAGE: P[] = [[26, 118], [182, 118], [182, 208], [26, 208]];
const RULES = [137, 155, 173, 191];
const CAT = 94;
const BOOK = 124;

function her(s: Sheet): { paper: P[][]; marks: string } {
	const head = smooth([[204, 52], [212, 40], [228, 36], [244, 42], [244, 92], [214, 92], [205, 78], [202, 64]], true);
	const tail = smooth([[220, 70], [228, 68], [232, 80], [229, 98], [222, 100], [219, 84]], true);
	const tie = ellipse(226, 70, 3.2, 2.4, 10);
	const band = smooth([[203, 60], [208, 44], [222, 36], [240, 37], [244, 40]]);
	const cup = smooth([[198, 58], [206, 54], [209, 64], [206, 76], [199, 74], [196, 66]], true);
	const scarf = smooth([[203, 90], [224, 94], [244, 92], [244, 104], [222, 106], [200, 100]], true);
	const back = smooth([[244, 98], [222, 102], [198, 104], [186, 118], [184, 150], [190, 210], [244, 210]], true);
	const sleeve = smooth([[200, 112], [191, 132], [183, 160], [174, 186], [184, 194], [196, 170], [208, 136]], true);
	const hand = smooth([[164, 188], [172, 186], [178, 193], [174, 201], [165, 200], [161, 194]], true);
	dab(s, head, HAIR);
	dab(s, tail, HAIR);
	dab(s, back, SWEATER);
	dab(s, sleeve, SWEATER);
	dab(s, scarf, SCARF);
	dab(s, hand, '#f3d2b6');
	dab(s, cup, CUPS);
	const marks = onAccent(s, () => {
		loop(s, back, 1.5);
		loop(s, sleeve, 1.3);
		// Ribbed cuff, the seam down the sleeve, the fold at the shoulder.
		draw(s, [[173, 189], [181, 194]], 0.7);
		draw(s, [[175, 186], [183, 191]], 0.7);
		draw(s, smooth([[204, 118], [197, 134], [189, 156]]), 0.6);
		shade(s, smooth([[230, 110], [244, 108], [244, 210], [214, 210], [222, 160]], true), -0.9, 1.8);
		loop(s, scarf, 1.3);
		for (const x of [210, 218, 226, 234]) draw(s, [[x, 93 + (x - 210) * 0.05], [x - 1, 104]], 0.6);
		loop(s, hand, 1.1);
		draw(s, [[167, 192], [173, 191]], 0.6);
		// Her pencil, its tip on the page.
		draw(s, [[152, 205], [170, 186]], 1.2);
		draw(s, [[153.2, 205.8], [171.2, 186.8]], 0.6);
		draw(s, [[150.6, 206.6], [152.6, 205.2]], 1.6);
		loop(s, head, 1.4);
		for (const strand of [[[212, 44], [218, 60], [220, 72]], [[226, 38], [227, 56], [226, 68]], [[238, 42], [234, 58], [230, 70]], [[208, 64], [212, 80], [212, 88]], [[240, 64], [236, 80], [234, 90]]] as P[][])
			draw(s, smooth(strand), 0.6);
		shade(s, smooth([[232, 46], [244, 48], [244, 90], [236, 88], [236, 66]], true), -0.9, 1.6);
		loop(s, tail, 1.2);
		draw(s, smooth([[224, 76], [226, 88], [225, 96]]), 0.6);
		loop(s, tie, 0.9);
		draw(s, band, 2.4);
		draw(s, smooth([[205, 61], [210, 46], [222, 39], [240, 40]]), 0.8);
		loop(s, cup, 1.5);
		shade(s, cup, -0.9, 1.2);
	});
	return { paper: [head, tail, back, sleeve, scarf, hand, cup], marks };
}

function room(): string {
	const s = sheet(14101);
	const paper: P[][] = [PAGE];
	let marks = '';
	marks += windowAt(s, 50, 4, 170, SILL);
	paper.push(...sillAt(s, 44, 176, SILL));
	const hanging = hangingPlant(s, 34, 16, 0.9, 0);
	paper.push(...hanging.paper);
	marks += hanging.marks;

	// The desk's back edge, where it meets the wall under the window.
	draw(s, [[22, DESK], [200, DESK]], 1.3);
	draw(s, [[22, DESK + 2.5], [198, DESK + 2.5]], 0.5);
	const light = lamp(s, 14, 112, 1.05, false);
	paper.push(...light.paper);
	marks += light.marks;
	// A mug of tea by the window.
	const mug = box(98, 96, 108, 108);
	paper.push(mug);
	loop(s, mug, 1.1);
	draw(s, arc(108, 101.5, 3.4, 3.4, -80, 80, 6), 1);
	draw(s, [[98, 98.5], [108, 98.5]], 0.5);
	shade(s, ellipse(104, 109, 7, 1.6, 12), 0, 1);

	// The notebook: spiral along the top, ruled lines, a margin, a heading.
	loop(s, PAGE, 1.6);
	shade(s, box(28, 208, 184, 210), -0.9, 1.2);
	for (let x = 34; x <= 176; x += 8) {
		loop(s, ellipse(x, 118, 2, 3.4, 10), 0.8);
		dot(s, x, 123, 0.9);
	}
	for (const y of RULES) draw(s, [[28, y], [180, y]], 0.45);
	dab(s, [[47.5, 124], [48.5, 124], [48.5, 207], [47.5, 207]], SCARF);
	marks += onAccent(s, () => draw(s, [[48, 124], [48, 207]], 0.5));
	letter(s, 'TO DO', 56, 125, 1.1, 1);
	draw(s, smooth([[55, 136], [74, 134.6], [88, 135.4]]), 0.8);

	const person = her(s);
	paper.push(...person.paper);
	marks += person.marks;
	return finish(s, VIEW, paper, marks);
}

// The cat on the sill, asleep or eating: two frames side by side, each 64 x 36, the first cropped from (CAT - 34, 52).
function cats(): string {
	const s = sheet(14301);
	const asleep = sleepingCat(s, CAT, SILL, 1);
	// Fed: the same loaf, awake and sitting up, its head down in the bowl beside it.
	const dx = 56;
	const body = place(smooth([[-14, 0], [-16, -10], [-10, -22], [0, -26], [8, -22], [12, -12], [12, 0]], true), CAT + dx, SILL);
	const head = place(smooth([[10, -12], [16, -16], [24, -14], [28, -6], [24, -1], [14, -3]], true), CAT + dx, SILL);
	const ears = [place([[16, -15], [17, -22], [21, -15]], CAT + dx, SILL), place([[22, -14], [25, -20], [26, -11]], CAT + dx, SILL)];
	const tailCurl = place(smooth([[-14, -2], [-22, -1], [-26, -6], [-22, -10]]), CAT + dx, SILL);
	const bowl = place(smooth([[18, -6], [35, -6], [32.5, 0], [20.5, 0]], true), CAT + dx, SILL);
	dab(s, body, GINGER);
	dab(s, head, GINGER);
	for (const ear of ears) dab(s, ear, GINGER);
	dab(s, bowl, '#7fb0d8');
	const fed = onAccent(s, () => {
		loop(s, body, 1.4);
		draw(s, tailCurl, 1.3);
		for (const fx of [-6, -1, 4]) draw(s, place([[fx, -24], [fx + 1, -18], [fx, -13]], CAT + dx, SILL), 0.8);
		draw(s, place([[-8, 0], [-8, -6]], CAT + dx, SILL), 0.9);
		draw(s, place([[6, 0], [6, -7]], CAT + dx, SILL), 0.9);
		loop(s, bowl, 1.2);
		// Kibble heaped in the bowl, then the head over it.
		for (const [kx, ky] of [[22, -7], [25.5, -8.5], [29, -8], [32.5, -7], [27, -6.5]] as const) loop(s, place(ellipse(kx, ky, 1.4, 1.1, 8), CAT + dx, SILL), 0.6);
		loop(s, head, 1.3);
		for (const ear of ears) loop(s, ear, 1.1);
		draw(s, place(arc(19, -9, 1.8, 1, 10, 170, 6), CAT + dx, SILL), 0.8);
		draw(s, place([[24, -8], [31, -10]], CAT + dx, SILL), 0.4);
		shade(s, place(smooth([[2, -24], [10, -14], [10, -2], [4, -2]], true), CAT + dx, SILL), -0.9, 1.5);
	});
	return finish(s, `${CAT - 34} 52 128 36`, [...asleep.paper, body, head, ...ears, bowl], asleep.marks + fed);
}

// Her textbook on the desk, open at chapter 4 or shut: two frames side by side, each 52 x 28, cropped from (BOOK - 2, 90).
function books(): string {
	const s = sheet(14401);
	const at = (points: P[]) => place(points, BOOK - 2, 90);
	const left = at([[2, 26], [26, 24], [26, 4], [4, 6]]);
	const right = at([[26, 24], [50, 26], [48, 6], [26, 4]]);
	for (const pageEdge of [left, right]) loop(s, pageEdge, 1.2);
	draw(s, at([[26, 4], [26, 24]]), 1);
	letter(s, '4', BOOK + 8, 98, 0.8, 0.9);
	for (const y of [14, 17, 20]) draw(s, at([[7, y], [23, y - 0.4]]), 0.4);
	for (const y of [9, 12, 15, 18, 21]) draw(s, at([[29, y - 0.4], [45, y]]), 0.4);
	const shut = (points: P[]) => place(points, BOOK + 50, 90);
	const cover = shut([[2, 22], [48, 22], [46, 6], [4, 6]]);
	const ribbon = shut([[30, 22], [33, 22], [33, 27], [31.5, 25.5], [30, 27]]);
	dab(s, cover, SCARF);
	const marks = onAccent(s, () => {
		loop(s, cover, 1.4);
		draw(s, shut([[8, 22], [8, 6]]), 0.8);
		draw(s, shut([[2, 24], [48, 24]]), 0.8);
		shade(s, shut([[2, 22], [8, 22], [8, 6], [4, 6]]), -0.9, 1.3);
		loop(s, ribbon, 0.8);
	});
	return finish(s, `${BOOK - 2} 90 104 28`, [left, right, cover], marks);
}

// The lamp's light: lit, a warm pool across the notebook with the bulb glowing; off, the bulb dark and the room in shadow. Two frames, each the whole 240 x 210, one above the other.
function lights(): string {
	const pool = glowAt(14, 112, 1.05);
	const spread = smooth([[34, 82], [72, 112], [150, 142], [174, 190], [120, 204], [32, 204], [26, 150], [20, 116]], true);
	const bulb = place(ellipse(19, -28.5, 3.4, 2.2, 10), 14, 112, 1.05);
	const lit =
		'<style>@media(prefers-color-scheme:dark){.far{opacity:.22}.near{opacity:.6}}</style>' +
		`<path class="far" fill="${YELLOW}" opacity=".35" d="${wash(spread, 14501, 4, 6)}"/>` +
		`<path class="near" fill="${YELLOW}" opacity=".5" d="${wash(pool, 14502, 1.5, 2.5)}"/>` +
		`<path fill="${YELLOW}" d="${wash(bulb, 14503, 0.6, 0.6)}"/>`;
	const night = sheet(14601);
	shade(night, box(0, 210, 240, 300), 0.75, 2.1);
	shade(night, box(0, 210, 240, 300), -0.6, 3.2);
	const off = `<path d="${night.hatch}" fill="none" stroke="#1d2340" stroke-width=".7" stroke-linecap="round" opacity=".4"/>`;
	return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 240 420"><clipPath id="lit"><path d="M0 0H240V210H0Z"/></clipPath><g clip-path="url(#lit)">${lit}</g>${off}</svg>`;
}

// One pencil tick and the pencil line that strikes a done line through.
function tick(): string {
	const s = sheet(14701);
	draw(s, [[2, 7], [5, 10.5], [11, 1.5]], 1.4);
	return finish(s, '0 0 12 12', []).replace(/class="i"/, 'class="i" fill="#6b6255"');
}

function strike(): string {
	const s = sheet(14801);
	draw(s, smooth([[1, 3], [30, 2], [60, 3.4], [99, 2.2]]), 1);
	return finish(s, '0 0 100 6', []);
}

// The tiny box drawn at the start of each line.
function square(): string {
	const s = sheet(14901);
	loop(s, roundRect(1.5, 1.5, 10.5, 10.5, 1), 1);
	return finish(s, '0 0 12 12', []);
}

write('elements-label2-room2', room());
write('elements-label2-cat2', cats());
write('elements-label2-book2', books());
write('elements-label2-lamp2', lights());
write('elements-label2-tick', tick());
write('elements-label2-strike', strike());
write('elements-label2-box', square());
