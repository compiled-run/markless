import { PINK, YELLOW, arc, dab, draw, guy, loop, shade, sheet, svg, write } from './kit.ts';
import type { Guy } from './kit.ts';
import type { P } from '../../components/figures/ink/ink.ts';
import { ellipse } from '../../components/figures/ink/desk.ts';

const CAST: Record<string, Guy> = {
	ram: { seed: 11, head: [19, 26], hair: 'messy', eyes: 'wide', mouth: 'grin', top: 'crew', accent: [YELLOW, 'chest'] },
	melon: { seed: 23, head: [20, 26], hair: 'quiff', eyes: 'lids', mouth: 'smirk', top: 'blazer', accent: [PINK, 'shoulder'] },
	linus: { seed: 37, head: [24, 24], hair: 'messy', eyes: 'angry', mouth: 'frown', beard: 'full', top: 'tee', accent: [YELLOW, 'chest'] },
	mark: { seed: 41, head: [19, 25], hair: 'flat', eyes: 'dots', mouth: 'flat', antenna: true, top: 'tee' },
	grandalf: { seed: 53, head: [18, 23], hair: 'long', eyes: 'angry', mouth: 'flat', beard: 'long', hat: 'wizard', top: 'robe', accent: [YELLOW, 'hat'] },
	frodough: { seed: 67, head: [22, 22], hair: 'curly', eyes: 'wide', mouth: 'wobble', top: 'hoodie', accent: [PINK, 'cheek'] },
	smeagle: { seed: 71, head: [23, 21], hair: 'wisps', eyes: 'big', mouth: 'grin', ears: 'bat', top: 'bare' },
	legolass: { seed: 83, head: [18, 25], hair: 'long', eyes: 'lids', mouth: 'smirk', ears: 'pointy', top: 'crew', accent: [PINK, 'shoulder'] },
};

const AGES: Record<number, Omit<Guy, 'seed'>> = {
	8: { head: [22, 21], hair: 'messy', eyes: 'wide', mouth: 'grin', top: 'tee', accent: [PINK, 'cheek'] },
	28: { head: [19, 25], hair: 'quiff', eyes: 'dots', mouth: 'smile', top: 'hoodie', accent: [YELLOW, 'chest'] },
	48: { head: [20, 25], hair: 'flat', eyes: 'dots', mouth: 'flat', glasses: true, top: 'blazer' },
	68: { head: [20, 25], hair: 'sides', grey: true, eyes: 'dots', mouth: 'smile', glasses: true, wrinkles: true, top: 'blazer' },
	88: { head: [19, 24], hair: 'wisps', grey: true, eyes: 'lids', mouth: 'smile', beard: 'full', wrinkles: true, top: 'crew' },
};

function bag(): string {
	const s = sheet(101);
	const body: P[] = [[34, 36], [86, 36], [93, 108], [27, 108]];
	const fold: P[] = [[31, 22], [89, 22], [86, 36], [34, 36]];
	const label = ellipse(60, 74, 17, 15, 22);
	dab(s, label, YELLOW);
	loop(s, body, 1.7);
	loop(s, fold, 1.5);
	draw(s, [[35, 29], [85, 29]], 0.9);
	draw(s, arc(60, 74, 17, 15, 0, 360, 22), 1.2);
	draw(s, arc(60, 74, 7, 9, 0, 360, 16), 1.2);
	draw(s, [[57, 66], [62, 72], [58, 77], [62, 82]], 1);
	draw(s, [[42, 98], [78, 98]], 0.9);
	shade(s, [[76, 38], [86, 38], [92, 106], [80, 106]], -0.9, 3);
	// Cropped to the bag and held to the bottom of its slot.
	return svg(s, '22 16 76 94').replace('<svg ', '<svg preserveAspectRatio="xMidYMax meet" ');
}

function shelf(): string {
	const s = sheet(151);
	const board: P[] = [[3, 5], [237, 4], [238, 13], [2, 14]];
	loop(s, board, 1.6);
	draw(s, [[8, 9.5], [70, 9], [150, 10], [232, 9]], 0.7);
	for (const x of [44, 196]) {
		loop(s, [[x - 9, 14], [x + 9, 14], [x, 27]], 1.3);
		shade(s, [[x, 15], [x + 8, 15], [x + 1, 25]], -0.9, 2.4);
	}
	shade(s, [[4, 14], [236, 14], [236, 17], [4, 17]], -0.9, 3);
	// Stretched to the pane's width at a fixed height, so the bags always stand on the board.
	return svg(s, '0 0 240 30').replace('<svg ', '<svg preserveAspectRatio="none" ');
}

function basket(): string {
	const s = sheet(131);
	const side: P[] = [[20, 56], [100, 56], [90, 106], [30, 106]];
	loop(s, side, 1.7);
	draw(s, arc(60, 56, 30, 38, 180, 360, 18), 1.5);
	for (const x of [38, 52, 68, 82]) draw(s, [[x - (60 - x) * 0.12, 60], [x, 103]], 0.9);
	draw(s, [[24, 72], [96, 72]], 0.9);
	draw(s, [[27, 89], [93, 89]], 0.9);
	shade(s, [[70, 58], [98, 58], [90, 104], [72, 104]], -0.9, 3);
	return svg(s);
}

for (const [name, look] of Object.entries(CAST)) write(name, guy(look));
for (const [age, look] of Object.entries(AGES)) write(`sam-${age}`, guy({ seed: 7, bust: true, ...look }));
write('bag', bag());
write('shelf', shelf());
write('basket', basket());
