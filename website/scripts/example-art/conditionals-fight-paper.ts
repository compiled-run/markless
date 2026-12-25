// "Fight or run?" round, variant 2: her meter is paper. Each hit tears the slice off as a red scrap that flutters down, and a whole bar gone gets its count scribbled out.
import { dab, draw, loop, shade, write } from './kit.ts';
import type { Sheet } from './kit.ts';
import type { P } from '../../components/figures/ink/ink.ts';
import { RED, onAccent } from './computed-chain-kit.ts';
import { marksDrawing, writeFightShared } from './conditionals-fight-kit.ts';

// The first tenth of the top bar, where the scrap is drawn: x 8 to 27.4, y 7 to 21.
const [CX, CY] = [17.7, 14];

/** The torn slice, turned by `deg` and squeezed to `wide` as it flips over in the air. */
function scrap(s: Sheet, deg: number, wide: number): string {
	const a = (deg * Math.PI) / 180;
	const torn: P[] = [[-9.7, -7], [-4, -6.2], [1, -7.3], [5.5, -6.4], [9.7, -7], [8.6, -3], [10.2, 1], [8.8, 4.5], [9.7, 7], [4.5, 6.2], [0, 7.4], [-5, 6.3], [-9.7, 7], [-8.7, 2.5], [-10.1, -1.5]];
	const pts = torn.map(([x, y]): P => [CX + (x * wide * Math.cos(a) - y * Math.sin(a)), CY + (x * wide * Math.sin(a) + y * Math.cos(a))]);
	dab(s, pts, RED);
	return onAccent(s, () => {
		loop(s, pts, 1);
		shade(s, pts, -0.9, 2.4);
	});
}

/** A fast loop-de-loop scribble over the bar count under the meter. */
function scribble(s: Sheet) {
	const line: P[] = [];
	for (let i = 0; i <= 16; i++) line.push([201 + i * 2.2 + (i % 2) * 2.5, i % 2 ? 27 + (i % 3) : 44 - (i % 4)]);
	draw(s, line, 1.3);
	draw(s, [[199, 37], [238, 33]], 1.4);
}

writeFightShared();
write('fight-scrap-a', marksDrawing(8401, (s) => scrap(s, 0, 1)));
write('fight-scrap-b', marksDrawing(8402, (s) => scrap(s, 28, 0.55)));
write('fight-scrap-c', marksDrawing(8403, (s) => scrap(s, -22, 0.8)));
write('fight-scribble', marksDrawing(8411, (s) => scribble(s)));
