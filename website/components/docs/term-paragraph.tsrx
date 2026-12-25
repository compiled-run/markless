import Term from './term.tsrx';
import { splitTerms } from './term-split.ts';

/** A paragraph of body text whose listed words open a `Term`. `terms` lists them, space separated. A component because MDX cannot put one inside a markdown paragraph. */
export default function TermParagraph({ text, terms }: { readonly text: string; readonly terms: string }) @{
	const pieces = splitTerms(text, terms);

	// A div: each term's popup is a div, which a <p> cannot hold.
	<div class="term-paragraph" role="paragraph">
		@for (const piece of pieces; key piece.key) {
			@if (piece.term) {
				<Term word={piece.text} />
			} @else {
				<>{piece.text}</>
			}
		}
		<style>
			.term-paragraph {
				margin-block: var(--space-s);
				font-family: 'Shantell Sans', 'Shantell Sans fallback', system-ui, sans-serif;
			}
		</style>
	</div>
}
