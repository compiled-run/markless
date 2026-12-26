// The guest-list printout beside the small page it produces: each pressable part of the file carries one mark, and each spot on the page knows which parts light it.
import { ellipse, roundRect } from '../ink/scene.ts';
import { outline, pathOf, r1, wash } from '../ink/ink.ts';
import { type Guests, LINES, NOTES, PARTS } from './model.ts';
import { baselineV, columnU, createPrintout, PRINT, type Token } from './printout.ts';
import { sketcher } from './sketch.ts';

const print = createPrintout();
const longest = Math.max(...LINES.map((line, i) => columnU(i, line.text.length)));
const view = { width: r1((longest + PRINT.left) * print.scale), height: r1((baselineV(LINES.length - 1) + PRINT.padding) * print.scale) };

const percent = (n: number) => Math.round(n * 1000) / 1000 + '%';

/** One mark per part: a yellow swipe over a value, a bracket beside anything else; and the box a press lands in, as CSS percentages of the view. */
function parts() {
	return PARTS.map((part, k) => {
		const from = LINES[part.line]!.text.indexOf(part.text);
		const to = from + part.text.length;
		const swipe = part.kind === 'value' ? print.values.find((value) => value.part === part.key)! : undefined;
		const mark = swipe ? { d: swipe.d, length: swipe.length, width: swipe.width } : { ...print.bracket(part.line, part.to, 7400 + k * 11), width: 0 };
		const box = print.box(part.line, from, to);
		return {
			key: part.key,
			kind: part.kind,
			swipe: Boolean(swipe),
			mark,
			hint: print.hint(part.line, from, to, 7300 + k * 5),
			hit: 'left:' + percent(box.x0 / view.width * 100) + ';top:' + percent(box.y0 / view.height * 100) + ';width:' + percent(((box.x1 - box.x0) / view.width) * 100) + ';height:' + percent(((box.y1 - box.y0) / view.height) * 100),
			label: part.name,
		};
	});
}

const on = (...keys: string[]) => keys.map((key) => 'on-' + key).join(' ');

function page() {
	const width = 230;
	const height = 270;
	const k = sketcher(width, height, [], 14);
	let seed = 8100;
	const next = () => (seed += 7);
	const win = { x0: 6, y0: 8, x1: 220, y1: 218 };
	k.paper(win.x0, win.y0, win.x1, win.y1, 8);
	k.shape(pathOf(roundRect(7, 9, 219, 44, 7), true), 'chrome');
	k.shape(outline([[win.x0, 44], [win.x1, 44]], { w: 1.2, seed: next() }, false), 'ink');
	for (const [i, color] of ['coral', 'honey', 'mint'].entries()) {
		const dot = ellipse(18 + 12 * i, 26, 4, 4, 16);
		k.shape(pathOf(dot, true), color);
		k.shape(outline(dot, { w: 0.85, seed: next() }), 'ink');
	}
	const address = roundRect(54, 15, 187, 37, 10);
	k.shape(pathOf(address, true), 'address');
	k.shape(outline(address, { w: 1, seed: next() }), 'ink');
	k.text(120, 30, 'guests.example', 'url mid');
	const reload = { x: 203, y: 26 };

	const left = 24;
	const rows = { ada: 80, grace: 112, ghost: 144, button: { y0: 164, y1: 196 } };
	const strip = (base: number) => roundRect(left - 6, base - 20, 200, base + 8, 8);
	const tight = (base: number, w: number) => roundRect(left - 5, base - 17, left + w, base + 6, 9);
	const lit = (poly: [number, number][], cls: string) => k.shape(wash(poly, next(), 1.2, 2.2), 'wash ' + cls);

	lit(roundRect(16, 52, 210, 208, 10), on('section'));
	lit(strip(rows.ada), on('for') + ' full-only');
	lit(strip(rows.grace), on('for') + ' full-only');
	lit(strip(rows.ada), on('class') + ' full-only');
	lit(tight(rows.ada, 34), on('name') + ' full-only');
	lit(tight(rows.grace, 46), on('name') + ' full-only');
	lit(tight(rows.ada, 86), on('if') + ' empty-only');
	lit(roundRect(left - 4, rows.button.y0 - 3, 104, rows.button.y1 + 3, 9), on('onclick'));
	k.shape(wash(roundRect(left + 2, rows.button.y0 + 2, 98, rows.button.y1 - 2, 6), next(), 0.8, 1.6), 'press');

	const slot = roundRect(left - 4, rows.ghost - 19, 200, rows.ghost + 8, 6);
	k.shape(pathOf(slot, true), 'ghost ' + on('if') + ' full-only');
	k.text(left, rows.ghost, 'No one yet', 'ghost-text ' + on('if') + ' full-only');

	k.text(left, rows.ada, 'Ada', 'ui host full-only ' + on('section', 'for', 'class', 'name'));
	k.text(left, rows.grace, 'Grace', 'ui full-only ' + on('section', 'for', 'name'));
	k.text(left, rows.ada, 'No one yet', 'ui empty-only ' + on('section', 'if'));
	k.shape(outline(roundRect(left, rows.button.y0, 100, rows.button.y1, 6), { w: 1.3, heavy: 0.6, seed: next() }), 'ink');
	k.text((left + 100) / 2, rows.button.y1 - 10, 'Clear', 'ui mid ' + on('section', 'onclick'));

	const notes = PARTS.flatMap((part) =>
		(['full', 'empty'] as const satisfies readonly Guests[]).map((guests) => ({ key: part.key + '-' + guests, cls: 'note ' + on(part.key) + ' ' + guests + '-only', text: NOTES[part.key]![guests] })),
	);
	const box = (x0: number, y0: number, x1: number, y1: number) =>
		'left:' + percent((x0 / width) * 100) + ';top:' + percent((y0 / height) * 100) + ';width:' + percent(((x1 - x0) / width) * 100) + ';height:' + percent(((y1 - y0) / height) * 100);
	return {
		...k.out,
		notes,
		noteAt: { x: width / 2, y: 251 },
		clear: box(left - 2, rows.button.y0 - 2, 102, rows.button.y1 + 2),
		reload: box(reload.x - 16, reload.y - 17, reload.x + 16, reload.y + 17),
	};
}

/** The printout and its page, frozen into printout.art.ts. `tokens` is the file in the site's code colours. */
export function drawing(tokens: readonly (readonly Token[])[]) {
	const all = parts();
	return {
		view,
		fontSize: PRINT.size * print.scale,
		lines: print.lines(tokens),
		parts: all,
		hints: all.map((part) => part.hint).join(''),
		page: page(),
	};
}
