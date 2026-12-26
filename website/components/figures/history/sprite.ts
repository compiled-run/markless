// One <symbol> per drawing, painted through custom properties because a stylesheet cannot reach into a <use> clone.
import { ARROW, DRAWINGS, type Drawing } from './drawings.ts';

const TINT = {
	yellow: 'style="fill:var(--history-yellow);opacity:var(--history-wash-opacity)"',
	pink: 'style="fill:var(--history-pink);opacity:var(--history-wash-opacity)"',
} as const;

function logo(drawing: Drawing): string {
	return [
		`<path style="fill:var(--history-tone);fill-rule:evenodd;opacity:var(--history-tone-opacity)" d="${drawing.tone}"/>`,
		drawing.hatch ? `<path fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" opacity=".8" d="${drawing.hatch}"/>` : '',
		`<path fill="currentColor" d="${drawing.ink}"/>`,
	].join('');
}

/** A sketch's washes, hatching and ink; in dark the ink over a wash is drawn again in the on-wash color, cut to the wash. */
function sketch(name: string, drawing: Drawing): string {
	const tints = drawing.tints ?? [];
	const parts = tints.map((tint) => `<path ${TINT[tint.colour]} d="${tint.d}"/>`);
	if (drawing.hatch) parts.push(`<path id="${name}-hatch" fill="none" stroke="currentColor" stroke-width=".7" stroke-linecap="round" opacity=".75" d="${drawing.hatch}"/>`);
	parts.push(`<path id="${name}-ink" fill="currentColor" d="${drawing.ink}"/>`);
	if (tints.length > 0) {
		const clip = tints.map((tint) => `<path d="${tint.d}"/>`).join('');
		parts.push(
			`<clipPath id="${name}-wash">${clip}</clipPath><g clip-path="url(#${name}-wash)" style="display:var(--history-on-wash-display,none);color:var(--history-on-wash)">${drawing.hatch ? `<use href="#${name}-hatch"/>` : ''}<use href="#${name}-ink"/></g>`,
		);
	}
	return parts.join('');
}

export function historySprite(): string {
	const symbols = Object.entries(DRAWINGS).map(
		([name, drawing]) =>
			`<symbol id="${name}" viewBox="${drawing.viewBox}" overflow="visible">${drawing.kind === 'logo' ? logo(drawing) : sketch(name, drawing)}</symbol>`,
	);
	symbols.push(
		`<symbol id="arrow" viewBox="0 0 40 24" overflow="visible"><path fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" d="${ARROW}"/></symbol>`,
	);
	return `<svg xmlns="http://www.w3.org/2000/svg">\n${symbols.join('\n')}\n</svg>\n`;
}
