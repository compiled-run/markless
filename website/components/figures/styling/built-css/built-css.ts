// Two source sheets with file tabs, a terminal, the built stylesheet and two cards on the page: each piece its own viewBox, laid out in design units and frozen into built-css.art.ts.
import { r1 } from '../../ink/ink.ts';
import { at, curve, ellipse, hatch, line, outline, roundRect, shape, stroke, wash } from './pen.ts';
import type { P } from './pen.ts';
import { builtRule, FILES, ORDER, SHEET, type File, type Scopes } from './model.ts';

/** Code size in design units and the Recursive MONO advance, measured at 0.6 em. */
const CODE = 16;
const TAB = 12;
const ADV = 0.6;
const LINE = 22;

const width = (text: string, size = CODE) => text.length * size * ADV;
const loop = (pts: P[]): P[] => [...pts, pts[0] as P];
const pct = (v: number, of: number) => r1((v / of) * 1000) / 10 + '%';

/** A sheet of paper with a file tab on its top edge: paper, ink, and a hatched shadow down its right and bottom. */
function sheetArt(w: number, h: number, tab: string, seed: number) {
	const tabW = width(tab, TAB) + 22;
	const tabShape: P[] = [[10, 26], ...curve([[12, 12], [16, 4], [24, 3]], 3), [tabW - 4, 3], ...curve([[tabW + 4, 4], [tabW + 8, 12], [tabW + 10, 26]], 3)];
	const body = roundRect(3, 25, w - 5, h - 6, 5);
	const shadow: P[] = [[w - 5, 34], [w - 1, 37], [w - 1, h - 2], [12, h - 2], [9, h - 6], [w - 5, h - 6]];
	return {
		view: `0 0 ${at(w)} ${at(h)}`,
		paper: shape(body) + shape(tabShape),
		ink: outline(body, { w: 1.6, heavy: 1.2, seed, centre: [w / 2, h / 2] }) + line(tabShape, { w: 1.3, heavy: 0.8, seed: seed + 1 }),
		shade: hatch(shadow, 0.9, 2.7, seed + 2, { cluster: 4, skip: 0.2, trim: 0.4 }),
		tab: { x: at(22), y: at(20), text: tab },
	};
}

/** A source sheet: the file's `<style>` block, the rule's three lines and a ring round them. */
function sourceArt(file: File, seed: number) {
	const [w, h] = [240, 172];
	const x = (level: number) => 16 + level * 2 * CODE * ADV;
	const y = (k: number) => 56 + k * LINE;
	const rule = roundRect(x(1) - 9, y(1) - 20, x(2) + width(`background: ${FILES[file].colour};`) + 9, y(3) + 9, 9);
	return {
		file,
		...sheetArt(w, h, FILES[file].tab, seed),
		x: [x(0), x(1), x(2)].map(at),
		y: [0, 1, 2, 3, 4].map((k) => at(y(k))),
		colour: FILES[file].colour,
		ring: stroke(loop(rule), { w: 1.5, seed: seed + 5 }),
	};
}

/** The built stylesheet: its tab, one line per rule in the order the build wrote them, a wash under each added class and a ring per line. */
function builtArt(scopes: Scopes, seed: number) {
	const [w, h] = [400, 150];
	const x = 18;
	const rules = ORDER.map((file, k) => {
		const [name, added, body] = builtRule(file, scopes);
		const y = 70 + k * 42;
		const start = x + width(name);
		const end = x + width(name + added + body);
		const ring = roundRect(x - 9, y - 21, end + 9, y + 10, 9);
		return {
			file,
			label: `${name}${added}${body}, from ${FILES[file].tab}`,
			y: at(y),
			name,
			added,
			body,
			addedX: at(start),
			bodyX: at(start + width(added)),
			wash: wash([[start - 3, y - 15], [start + width(added) + 1, y - 15], [start + width(added) + 1, y + 5], [start - 3, y + 5]], seed + 10 + k, 1.6, 1.6),
			ring: stroke(loop(ring), { w: 1.5, seed: seed + 20 + k }),
			hit: `left:${pct(x - 10, w)};top:${pct(y - 22, h)};width:${pct(end - x + 20, w)};height:${pct(33, h)}`,
		};
	});
	return { ...sheetArt(w, h, SHEET, seed), x: at(x), rules };
}

/** The terminal: a dark strip with the command on its first line and the build's last line under it. */
function terminalArt(seed: number) {
	const [w, h] = [200, 74];
	const body = roundRect(4, 4, w - 6, h - 8, 9);
	const shadow: P[] = [[w - 6, 14], [w - 2, 17], [w - 2, h - 3], [14, h - 3], [11, h - 8], [w - 6, h - 8]];
	const command = '$ pnpm build';
	return {
		view: `0 0 ${at(w)} ${at(h)}`,
		slab: shape(body),
		ink: outline(body, { w: 1.6, heavy: 1.2, seed, centre: [w / 2, h / 2] }),
		shade: hatch(shadow, 0.9, 2.7, seed + 1, { cluster: 4, skip: 0.2, trim: 0.4 }),
		cursor: shape(roundRect(16 + width(command) + 4, 19, 16 + width(command) + 13, 37, 1.5)),
		command,
		x: at(16),
		y: [at(34), at(56)],
	};
}

/** A face and shoulders inside a round frame: a bob with a fringe, a smile, round glasses. */
function portrait(seed: number) {
	const [cx, cy, r] = [66, 84, 44];
	const frame = ellipse(cx, cy, r, r, 48);
	const face = ellipse(cx, cy - 6, 15, 18, 30);
	const hair: P[] = curve([[cx - 22, cy + 10], [cx - 23, cy - 14], [cx - 14, cy - 30], [cx, cy - 34], [cx + 14, cy - 30], [cx + 23, cy - 14], [cx + 22, cy + 10], [cx + 15, cy + 9], [cx + 15, cy - 16], [cx + 4, cy - 22], [cx - 9, cy - 16], [cx - 15, cy - 14], [cx - 15, cy + 9], [cx - 22, cy + 10]], 4);
	const edge = (yy: number) => Math.sqrt(r * r - (yy - cy) ** 2);
	const shoulders: P[] = curve([[cx - edge(cy + 30) + 1, cy + 30], [cx - 22, cy + 19], [cx - 8, cy + 15], [cx + 8, cy + 15], [cx + 22, cy + 19], [cx + edge(cy + 30) - 1, cy + 30]], 4);
	const lens = (x: number) => ellipse(x, cy - 7, 5.2, 4.6, 16);
	return {
		ink:
			outline(frame, { w: 1.3, heavy: 0.9, seed, centre: [cx, cy] }) +
			outline(face, { w: 1.1, heavy: 0.7, seed: seed + 1 }) +
			line(shoulders, { w: 1.2, heavy: 0.6, seed: seed + 2 }) +
			line(loop(lens(cx - 6)), { w: 0.9, seed: seed + 3 }) +
			line(loop(lens(cx + 6)), { w: 0.9, seed: seed + 4 }) +
			stroke([[cx - 1, cy - 7.5], [cx + 1, cy - 7.5]], { w: 0.8, seed: seed + 5, over: 0.2 }) +
			stroke(curve([[cx - 5, cy + 3], [cx, cy + 5.5], [cx + 5, cy + 3]], 3), { w: 0.9, seed: seed + 6, over: 0.2 }) +
			stroke([[cx - 3, cy + 15], [cx, cy + 22], [cx + 3, cy + 15]], { w: 0.8, seed: seed + 7, over: 0.2 }),
		dark: shape(hair),
		tone: hatch(shoulders.concat([[cx + 40, cy + 40], [cx - 40, cy + 40]]), 1.1, 2.4, seed + 8, { cluster: 3, skip: 0.2, trim: 0.3 }),
	};
}

/** A speckled mug on a saucer, handle to the right, a curl of steam. */
function mug(seed: number) {
	const [x0, x1, top, bottom] = [40, 88, 62, 118];
	const body: P[] = curve([[x0, top], [x0 + 1, (top + bottom) / 2], [x0 + 5, bottom - 4], [x0 + 12, bottom], [x1 - 12, bottom], [x1 - 5, bottom - 4], [x1 - 1, (top + bottom) / 2], [x1, top]], 4);
	const rim = ellipse((x0 + x1) / 2, top, (x1 - x0) / 2, 5, 30);
	const handle: P[] = curve([[x1 - 1, top + 10], [x1 + 14, top + 9], [x1 + 17, top + 24], [x1 + 8, top + 38], [x1 - 3, top + 40]], 5);
	const inner: P[] = curve([[x1 - 1, top + 17], [x1 + 8, top + 17], [x1 + 9, top + 25], [x1 + 4, top + 32], [x1 - 2, top + 33]], 4);
	const saucer = ellipse((x0 + x1) / 2 + 2, bottom + 2, 38, 7, 36);
	const speckles = Array.from({ length: 16 }, (_, k) => {
		const x = x0 + 7 + ((k * 23) % 36);
		const y = top + 12 + ((k * 17) % 38);
		return shape(ellipse(x, y, 1.1 + (k % 3) * 0.35, 1, 8));
	}).join('');
	const steam: P[] = curve([[64, 54], [59, 46], [66, 38], [60, 28]], 5);
	return {
		ink:
			line(saucer.slice(0, 19), { w: 1.3, heavy: 0.9, seed }) +
			line(saucer.slice(18).concat([saucer[0] as P]), { w: 0.9, seed: seed + 1 }) +
			line(body, { w: 1.4, heavy: 1, seed: seed + 2, centre: [64, 90] }) +
			line(loop(rim), { w: 1.2, seed: seed + 3 }) +
			line(handle, { w: 1.3, heavy: 0.8, seed: seed + 4 }) +
			line(inner, { w: 1, seed: seed + 5 }) +
			stroke(steam, { w: 0.9, seed: seed + 6, over: 0.3 }),
		dark: speckles,
		tone: hatch([[x1 - 14, top + 6], [x1, top + 4], [x1 - 2, bottom - 4], [x1 - 14, bottom - 2]], 1.3, 2.2, seed + 7, { cluster: 3, skip: 0.15, trim: 0.3 }),
	};
}

/** A card on the page: its face (filled by its file's rule), ink and pencil outlines, the picture, where its two lines of text sit, and a ring round it. */
function cardArt(file: File, scope: string, seed: number) {
	const [w, h] = [280, 180];
	const face = roundRect(8, 8, w - 10, h - 10, 16);
	const shadow: P[] = [[w - 10, 22], [w - 4, 26], [w - 4, h - 3], [22, h - 3], [18, h - 10], [w - 10, h - 10]];
	const picture = file === 'profile' ? portrait(seed + 10) : mug(seed + 10);
	const texts = file === 'profile' ? ['Juno Park', 'Potter'] : ['Speckled mug', '$18'];
	return {
		file,
		scope,
		label: `The ${FILES[file].card}, class card ${scope}`,
		view: `0 0 ${at(w)} ${at(h)}`,
		face: shape(face),
		ink: outline(face, { w: 1.7, heavy: 1.2, seed, centre: [w / 2, h / 2] }),
		pencil: shape(loop(face), false),
		shade: hatch(shadow, 0.9, 2.7, seed + 1, { cluster: 4, skip: 0.2, trim: 0.4 }),
		picture,
		texts,
		x: at(124),
		y: [at(84), at(112)],
		ring: stroke(loop(roundRect(1, 1, w - 3, h - 3, 23)), { w: 1.6, seed: seed + 3 }),
	};
}

/** The whole figure, frozen into built-css.art.ts. */
export function drawing(scopes: Scopes) {
	return {
		scopes,
		sources: (['profile', 'product'] as const).map((file, k) => sourceArt(file, 7100 + k * 50)),
		terminal: terminalArt(7300),
		built: builtArt(scopes, 7400),
		cards: (['profile', 'product'] as const).map((file, k) => cardArt(file, scopes[file], 7600 + k * 100)),
	};
}
