// Two size pickers, for the Shared "give each group its own copy" take: a clothes rail with a Breton shirt and a linen shirt on wooden hangers, each with the size marker on its hook, and a tailor's tape across the chest.
import { YELLOW, draw, loop, shade, sheet, write } from './kit.ts';
import type { Sheet } from './kit.ts';
import { pathOf } from '../../components/figures/ink/ink.ts';
import type { P } from '../../components/figures/ink/ink.ts';
import { ellipse, roundRect } from '../../components/figures/ink/desk.ts';
import { finish, onAccent } from './computed-chain-kit.ts';

const ECRU = '#f3ead6';
const NAVY = '#33456e';
const SAGE = '#b9cfa6';
const WOOD = '#d9a86c';
const STEEL = '#cfd6dc';
const INSIDE = '#d8cdb5';

// Every frame is 240 x 210: the rail at y 10, the hook's foot at the neck, (120, 36); the shirts are drawn at size L.
const solid = (s: Sheet, poly: P[], colour: string) => void (s.wash += `<path fill="${colour}" d="${pathOf(poly, true)}"/>`);
const lerp = (a: P, b: P, t: number): P => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
const mirror = (pts: P[]): P[] => pts.map(([x, y]) => [240 - x, y]);

// The rail, the hook over it and the wooden hanger's arms, which the shirt hangs in front of.
function hanger(): string {
	const s = sheet(9701);
	const rail: P[] = [[0, 8], [240, 8], [240, 13], [0, 13]];
	solid(s, rail, STEEL);
	const arms: P[] = [[58, 52], [116, 34], [124, 34], [182, 52], [180, 57], [120, 41], [60, 57]];
	solid(s, arms, WOOD);
	const marks = onAccent(s, () => {
		loop(s, rail, 1.4);
		draw(s, [[4, 10.5], [236, 10.5]], 0.5);
		loop(s, arms, 1.4);
		draw(s, [[70, 52], [118, 38]], 0.5);
	});
	// The hook, from over the rail down into the hanger.
	draw(s, [[120, 34], [120, 22], [122, 14], [126, 8], [130, 6], [134, 8], [134, 12]], 1.6);
	return finish(s, '0 0 240 210', [], marks);
}

// Breton shirt: ecru, a plain yoke, navy stripes from the chest down and on the sleeves, a wide boat neck.
function breton(s: Sheet, ox: number): string {
	const at = (pts: P[]) => pts.map(([x, y]) => [x + ox, y] as P);
	const body: P[] = [[64, 48], [98, 40], [120, 45], [142, 40], [176, 48], [170, 86], [168, 196], [72, 196], [70, 86]];
	const left: P[] = [[64, 48], [70, 86], [48, 148], [32, 142]];
	const right = mirror(left);
	const back: P[] = [[98, 40], [120, 36], [142, 40], [120, 45]];
	for (const part of [left, right, body]) solid(s, at(part), ECRU);
	solid(s, at(back), INSIDE);
	const edge = (y: number, a: P, b: P) => a[0] + ((b[0] - a[0]) * (y - a[1])) / (b[1] - a[1]);
	for (let y = 92; y < 192; y += 11) {
		const band: P[] = [[edge(y, [70, 86], [72, 196]), y], [edge(y, [170, 86], [168, 196]), y], [edge(y + 5, [170, 86], [168, 196]), y + 5], [edge(y + 5, [70, 86], [72, 196]), y + 5]];
		solid(s, at(band), NAVY);
	}
	for (const sleeve of [left, right]) {
		const [top, inner, cuffIn, cuffOut] = sleeve as [P, P, P, P];
		for (let t = 0.36; t < 0.92; t += 0.11) solid(s, at([lerp(top, cuffOut, t), lerp(top, cuffOut, t + 0.05), lerp(inner, cuffIn, t + 0.05), lerp(inner, cuffIn, t)]), NAVY);
	}
	return onAccent(s, () => {
		for (const part of [left, right]) loop(s, at(part), 1.4);
		loop(s, at(body), 1.6);
		draw(s, at([[98, 40], [120, 36], [142, 40]]), 1);
		draw(s, at([[74, 189], [166, 189]]), 0.6);
	});
}

// Linen shirt: sage, a pointed collar, a button placket, a chest pocket and rolled short sleeves.
function linen(s: Sheet, ox: number): string {
	const at = (pts: P[]) => pts.map(([x, y]) => [x + ox, y] as P);
	const body: P[] = [[64, 48], [104, 38], [120, 46], [136, 38], [176, 48], [170, 86], [170, 184], [150, 192], [120, 198], [90, 192], [70, 184], [70, 86]];
	const left: P[] = [[64, 48], [70, 86], [56, 112], [36, 102]];
	const right = mirror(left);
	const cuff: P[] = [[40, 94], [60, 104], [56, 112], [36, 102]];
	const back: P[] = [[104, 38], [120, 34], [136, 38], [120, 46]];
	const collarL: P[] = [[104, 38], [120, 47], [113, 62], [100, 44]];
	const collarR = mirror(collarL);
	const pocket: P[] = [[132, 84], [154, 84], [154, 106], [143, 110], [132, 106]];
	for (const part of [left, right, body]) solid(s, at(part), SAGE);
	solid(s, at(back), INSIDE);
	return onAccent(s, () => {
		for (const part of [left, right]) loop(s, at(part), 1.4);
		loop(s, at(body), 1.6);
		for (const part of [cuff, mirror(cuff)]) loop(s, at(part), 1);
		for (const part of [collarL, collarR]) loop(s, at(part), 1.3);
		draw(s, at([[104, 38], [120, 34], [136, 38]]), 1);
		draw(s, at([[116, 50], [116, 196]]), 0.8);
		draw(s, at([[124, 50], [124, 196]]), 0.8);
		for (let y = 66; y < 190; y += 22) loop(s, at(ellipse(120, y, 2, 2, 10)), 0.8);
		loop(s, at(pocket), 1.1);
		draw(s, at([[132, 89], [154, 89]]), 0.5);
		shade(s, at([[160, 90], [169, 90], [169, 182], [160, 186]]), -0.9, 3);
	});
}

// Both shirts in one sheet: Breton at x 0, linen at x 240.
function shirts(): string {
	const s = sheet(9801);
	const marks = breton(s, 0) + linen(s, 240);
	return finish(s, '0 0 480 210', [], marks);
}

// The size marker clipped round the hanger's hook, 26 x 18, the hook's slot through its top.
function label(): string {
	const s = sheet(9901);
	const tab = roundRect(1, 1, 25, 17, 4);
	solid(s, tab, '#f7a8c4');
	const marks = onAccent(s, () => {
		loop(s, tab, 1.2);
		loop(s, roundRect(11, 2.6, 15, 5, 1), 0.7);
	});
	return finish(s, '0 0 26 18', [], marks);
}

// A tailor's tape, 104 x 12: yellow, a tick every centimetre, a longer one every five.
function tape(): string {
	const s = sheet(9951);
	const strip: P[] = [[0, 1], [104, 1], [104, 11], [0, 11]];
	solid(s, strip, YELLOW);
	const marks = onAccent(s, () => {
		loop(s, strip, 1);
		for (let x = 2; x < 104; x += 2) draw(s, [[x, 1.5], [x, x % 10 === 0 ? 5 : 3.4]], 0.45);
	});
	return finish(s, '0 0 104 12', [], marks);
}

write('sh-sizes-hanger', hanger());
write('sh-sizes-shirts', shirts());
write('sh-sizes-label', label());
write('sh-sizes-tape', tape());
