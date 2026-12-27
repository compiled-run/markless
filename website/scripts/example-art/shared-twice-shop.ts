// Product photos for the Shared "give each group its own copy" carousel sample: a kettle and a backpack, each in three colours, side by side in one sheet.
// Run from website/: node --experimental-strip-types scripts/example-art/shared-twice-shop.ts
import { arc, dab, dot, draw, loop, shade, sheet, write } from './kit.ts';
import type { P } from '../../components/figures/ink/ink.ts';
import { ellipse, roundRect } from '../../components/figures/ink/desk.ts';
import { box, finish, part } from './shared-kit.ts';

const KETTLE = ['#e07a6a', '#8fc07a', '#7fb0d8'];
const BAG = ['#f2c75c', '#c9a7d8', '#9aa3ad'];

// Each photo is 100 x 90, drawn on a pale backdrop with a floor line.
function kettle(s: ReturnType<typeof sheet>, x: number, colour: string): string {
	return part(s, () => {
		dab(s, box(x + 2, 2, x + 98, 88), '#f3efe6');
		draw(s, [[x + 4, 74], [x + 96, 74]], 0.5);
		const body: P[] = [[x + 30, 70], [x + 26, 46], [x + 32, 32], [x + 68, 32], [x + 74, 46], [x + 70, 70]];
		dab(s, body, colour);
		loop(s, body, 1.4);
		const lid = ellipse(x + 50, 31, 18, 4, 20);
		dab(s, lid, colour);
		loop(s, lid, 1);
		dot(s, x + 50, 26, 2);
		draw(s, arc(x + 50, 30, 22, 16, 200, 340, 12), 2);
		draw(s, [[x + 28, 50], [x + 14, 40], [x + 10, 36]], 2.4);
		draw(s, [[x + 30, 70], [x + 70, 70]], 1.6);
		shade(s, [[x + 58, 36], [x + 70, 46], [x + 66, 68], [x + 56, 68]], -0.9, 2.4);
	});
}

function backpack(s: ReturnType<typeof sheet>, x: number, colour: string): string {
	return part(s, () => {
		dab(s, box(x + 2, 2, x + 98, 88), '#f3efe6');
		draw(s, [[x + 4, 78], [x + 96, 78]], 0.5);
		const bag = roundRect(x + 30, 22, x + 70, 76, 10);
		dab(s, bag, colour);
		loop(s, bag, 1.5);
		const pocket = roundRect(x + 36, 50, x + 64, 72, 5);
		dab(s, pocket, colour);
		loop(s, pocket, 1.1);
		draw(s, [[x + 36, 58], [x + 64, 58]], 0.9);
		draw(s, arc(x + 50, 22, 9, 7, 180, 360, 8), 1.6);
		draw(s, [[x + 30, 34], [x + 24, 60], [x + 30, 70]], 1.4);
		draw(s, [[x + 70, 34], [x + 76, 60], [x + 70, 70]], 1.4);
		shade(s, [[x + 60, 26], [x + 70, 34], [x + 70, 72], [x + 62, 74]], -0.9, 2.4);
	});
}

function photos(kind: 'kettle' | 'backpack'): string {
	const s = sheet(kind === 'kettle' ? 27101 : 27201);
	const colours = kind === 'kettle' ? KETTLE : BAG;
	const marks = colours.map((c, i) => (kind === 'kettle' ? kettle(s, i * 100, c) : backpack(s, i * 100, c))).join('');
	return finish(s, '0 0 300 90', [], marks);
}

write('shared-twice-kettle', photos('kettle'));
write('shared-twice-backpack', photos('backpack'));
