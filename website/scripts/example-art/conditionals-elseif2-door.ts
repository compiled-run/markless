// The locked door, second round: the open pack the reader drags things into, the floor they lie on, and the tick on the one the door took.
// The hall, the door's four states and the three items are elseif-door-*.svg from conditionals-elseif-door.ts.
import { dab, dot, draw, loop, shade, sheet, write } from './kit.ts';
import { pathOf } from '../../components/figures/ink/ink.ts';
import type { P } from '../../components/figures/ink/ink.ts';
import { ellipse } from '../../components/figures/ink/desk.ts';
import { box, finish, onAccent } from './computed-chain-kit.ts';
import { tick } from './conditionals-elseif2-kit.ts';

const LEATHER = '#c99b6d';

// 240 x 96: a long satchel lying open, three tall pockets lined with paper so a packed thing's name reads on them.
export const POCKETS = [40, 120, 200];

function pack(): string {
	const s = sheet(7301);
	const body: P[] = [[4, 14], [236, 14], [238, 94], [2, 94]];
	const flap: P[] = [[10, 14], [20, 2], [220, 2], [230, 14]];
	const pockets = POCKETS.map((x): P[] => [[x - 34, 20], [x + 34, 20], [x + 33, 90], [x - 33, 90]]);
	dab(s, body, LEATHER);
	dab(s, flap, LEATHER);
	const leather = onAccent(s, () => {
		loop(s, body, 1.6);
		loop(s, flap, 1.3);
		for (let x = 14; x < 228; x += 6) dot(s, x, 17, 0.5);
		for (const x of [80, 160]) shade(s, [[x - 4, 20], [x + 4, 20], [x + 4, 90], [x - 4, 90]], -0.9, 2.2);
		for (const x of [6, 234]) loop(s, ellipse(x, 54, 3, 6, 12), 1.1);
	});
	// The pockets go over the leather: paper, then their outlines in the page's ink.
	const lining = sheet(7321);
	for (const pocket of pockets) loop(lining, pocket, 1.3);
	const paper = `<path class="p" d="${pockets.map((pts) => pathOf(pts, true)).join('')}"/><path class="i" d="${lining.ink}"/>`;
	return finish(s, '0 0 240 96', [], leather + paper);
}

// 240 x 44: the floor line the things you have not packed lie on.
function floor(): string {
	const s = sheet(7331);
	draw(s, [[0, 40], [240, 40.5]], 1.4);
	for (const x of [2, 80, 160, 238]) draw(s, [[x, 41], [x - 2, 44]], 0.9);
	for (const [x, y] of [[30, 41], [118, 41], [200, 41]] as P[]) shade(s, box(x, y, x + 14, y + 3), -0.9, 1.6);
	return finish(s, '0 0 240 44', []);
}

write('elseif2-door-pack', pack());
write('elseif2-door-floor', floor());
tick('elseif2-door', 7361);
