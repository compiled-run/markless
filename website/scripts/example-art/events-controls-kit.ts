// Shared bits for the Events "read the right property" drawings: paper fills under the ink, and fixed colours.
import { svg } from './kit.ts';
import type { Sheet } from './kit.ts';
import { pathOf } from '../../components/figures/ink/ink.ts';
import type { P } from '../../components/figures/ink/ink.ts';

const PAPER = '<style>.p{fill:oklch(.914 .033 79)}@media(prefers-color-scheme:dark){.p{fill:oklch(.23 .012 90)}}</style>';

export const box = (x0: number, y0: number, x1: number, y1: number): P[] => [[x0, y0], [x1, y0], [x1, y1], [x0, y1]];

// The ink sheet over paper-coloured shapes, so what sits behind them is hidden; each group is one even-odd path, so a group can hold holes.
export function onPaper(s: Sheet, view: string, groups: P[][][]): string {
	const fill = groups.map((shapes) => `<path class="p" fill-rule="evenodd" d="${shapes.map((pts) => pathOf(pts, true)).join('')}"/>`).join('');
	return svg(s, view).replace('<style>', PAPER + '<style>').replace(/<\/style>/, `</style>${fill}`);
}

// Ink that stays dark in both themes, for marks drawn on a coloured patch; in dark the patch goes solid so it never muddies into the ground.
export function darkInk(s: Sheet, view: string): string {
	return svg(s, view).replace('@media(prefers-color-scheme:dark){.i{fill:#ebe2cc}.h{stroke:#ebe2cc}}', '@media(prefers-color-scheme:dark){[opacity]{opacity:1}}');
}
