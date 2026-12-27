/** A stretch of one piece: plain text, or text written in backticks, shown as code. */
export interface Mark {
	readonly key: string;
	readonly text: string;
	readonly code: boolean;
}

/** One run of a sentence: plain text, or a word or phrase that opens a `Term`. */
export interface Piece {
	readonly key: string;
	/** The run without its backticks: for a term, the word it explains. */
	readonly text: string;
	readonly term: boolean;
	readonly marks: readonly Mark[];
}

const marksOf = (raw: string): Mark[] =>
	raw
		.split('`')
		.map((text, i) => ({ key: 'm' + i, text, code: i % 2 === 1 }))
		.filter((mark) => mark.text !== '');

const piece = (key: string, raw: string, term: boolean): Piece => ({ key, text: raw.replaceAll('`', ''), term, marks: marksOf(raw) });

/**
 * Cuts `text` at the first whole-word match of each listed term, in sentence order. A string lists
 * single words, space separated. An array lists phrases whole, written as in `text`, backticks included.
 */
export function splitTerms(text: string, terms: string | readonly string[]): Piece[] {
	const words = typeof terms === 'string' ? terms.split(/\s+/).filter(Boolean) : terms;
	const hits = words
		.map((word) => ({ word, at: text.search(new RegExp(`(?<!\\w)${word.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(?!\\w)`)) }))
		.filter((hit) => hit.at >= 0)
		.sort((a, b) => a.at - b.at);
	const pieces: Piece[] = [];
	let from = 0;
	for (const { word, at } of hits) {
		if (at < from) continue;
		if (at > from) pieces.push(piece(`t${from}`, text.slice(from, at), false));
		pieces.push(piece(`w${at}`, word, true));
		from = at + word.length;
	}
	if (from < text.length) pieces.push(piece(`t${from}`, text.slice(from), false));
	return pieces;
}
