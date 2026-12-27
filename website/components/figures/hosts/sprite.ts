// One <symbol> per host, inked like the history page's logos and painted through the same custom properties.
import { inkPath, SIZE } from '../../docs/ink-logos.ts';
import { HOSTS, RUNTIMES } from './hosts.ts';
import { FINE, MARKS, PIECES } from './marks.ts';

// Bun's face, on its own logo's 80 by 70 grid: the folds on top, blush, eyes, mouth and tongue keep their own colours in both themes.
const BUN_FACE = '<g transform="translate(6 12) scale(1.2)"><path fill="none" stroke="#6b5a45" stroke-width="1.7" stroke-linecap="round" d="M35.6 6Q35.4 13 30.4 17.4M38.2 6.2Q42.4 12.4 39.8 18.4M41.2 6Q46.6 10 47.2 16.4M32 8Q29 14 22.6 16"/><ellipse cx="22.4" cy="41" rx="6.2" ry="3.7" fill="#f99bb8"/><ellipse cx="53.8" cy="41" rx="6.2" ry="3.7" fill="#f99bb8"/><ellipse cx="25.6" cy="33.2" rx="5.4" ry="5.7" fill="#2b2622"/><ellipse cx="50.6" cy="33.2" rx="5.4" ry="5.7" fill="#2b2622"/><circle cx="23.9" cy="31.2" r="2" fill="#fff"/><circle cx="48.9" cy="31.2" r="2" fill="#fff"/><path fill="#b71422" stroke="#2b2622" stroke-width="1.6" stroke-linejoin="round" d="M31.2 42.4Q38 41.6 45 42.4Q43.4 49.6 38.1 49.9Q32.8 49.6 31.2 42.4Z"/><path fill="#ff7376" d="M34.2 47.2Q38.2 43.8 42 47Q40.4 49 38.1 49Q35.8 49 34.2 47.2Z"/></g>';

/** One mark as a `<symbol>`: each piece toned in its colour, hatched and outlined. `over` is drawn on top as it is. */
export function inkSymbol({ id, pieces, seed, fine, hatchOpacity = '.8', over = '' }: {
	readonly id: string;
	readonly pieces: readonly { readonly d: string; readonly fill: string }[];
	readonly seed: number;
	readonly fine: boolean;
	readonly hatchOpacity?: string;
	readonly over?: string;
}): string {
	const drawn = pieces.map(({ d, fill }, piece) => {
		const { tone, hatch, ink } = inkPath(d, seed + piece * 3, fine);
		return `<path style="fill:${fill};fill-rule:evenodd;opacity:var(--history-tone-opacity)" d="${tone}"/><path fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" opacity="${hatchOpacity}" d="${hatch}"/><path fill="currentColor" d="${ink}"/>`;
	});
	return `<symbol id="${id}" viewBox="-10 -6 ${SIZE + 20} ${SIZE + 12}" overflow="visible">${drawn.join('')}${over}</symbol>`;
}

export const inkSheet = (symbols: readonly string[]): string => `<svg xmlns="http://www.w3.org/2000/svg">\n${symbols.join('\n')}\n</svg>\n`;

export const hostsSprite = (): string =>
	inkSheet(
		[...RUNTIMES, ...HOSTS].map(({ art }, at) =>
			inkSymbol({
				id: art,
				pieces: PIECES[art] ?? [{ d: MARKS[art]!, fill: 'var(--history-tone)' }],
				seed: 41 + at * 7,
				fine: art in PIECES || FINE.has(art),
				...(art === 'bun' ? { hatchOpacity: '.18', over: BUN_FACE } : {}),
			}),
		),
	);
