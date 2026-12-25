// The letters and the colour T3 gives a project without an icon of its own (projectIdentity.ts in its web app).
import { projectMonogram } from '@t3tools/shared/projectMonogram';

export interface ProjectBadgeView {
	readonly letters: string;
	/** Letters are drawn as wide as the badge; one alone takes half of it. */
	readonly width: 6 | 12;
	/** Its place among the badge colours. */
	readonly colour: number;
}

export const BADGE_COLOURS = 18;
const graphemes = new Intl.Segmenter(undefined, { granularity: 'grapheme' });

export function projectBadge(title: string): ProjectBadgeView {
	const letters = projectMonogram(title);
	const seed = title.normalize('NFKC').trim().toLocaleLowerCase('en-US') || 'project';
	let colour = 0;
	for (const glyph of seed) colour = (colour * 31 + (glyph.codePointAt(0) ?? 0)) % BADGE_COLOURS;
	return { letters, width: [...graphemes.segment(letters)].length === 1 ? 6 : 12, colour };
}
