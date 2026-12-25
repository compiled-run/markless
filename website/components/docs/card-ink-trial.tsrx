import { CONSTRUCT_DOCS, tooltipLabel } from '../../tooling/tsrx-docs.ts';
import { IDEAS, inkName, type Keyword, type Term, TERM_IDEAS, termName } from './card-ink-picks.ts';
import { GLOSSARY } from './term-glossary.ts';

/** Every candidate card's fixed text, worked out once. */
const ROWS = Object.fromEntries(
	(Object.keys(IDEAS) as Keyword[]).map((keyword) => {
		const doc = CONSTRUCT_DOCS[keyword]!;
		return [
			keyword,
			IDEAS[keyword].map((idea, i) => ({
				heading: i + 1 + '. ' + idea,
				keyword,
				ink: inkName(keyword),
				take: inkName(keyword) + '-' + (i + 1),
				title: keyword + ' · ' + doc.kind,
				kind: ' · ' + doc.kind,
				doc: doc.doc,
				label: tooltipLabel(keyword, doc),
			})),
		];
	}),
) as unknown as Record<Keyword, readonly Row[]>;

/** The same for every glossary term: the word as the title, its glossary line as the body. */
const TERM_ROWS = Object.fromEntries(
	(Object.keys(TERM_IDEAS) as Term[]).map((term) => [
		term,
		TERM_IDEAS[term].map((idea, i) => ({
			heading: i + 1 + '. ' + idea,
			keyword: term,
			ink: termName(term),
			take: termName(term) + '-' + (i + 1),
			title: term,
			kind: '',
			doc: GLOSSARY[term],
			label: term + ': ' + GLOSSARY[term],
		})),
	]),
) as unknown as Record<Term, readonly Row[]>;

type Row = { readonly heading: string; readonly keyword: string; readonly ink: string; readonly take: string; readonly title: string; readonly kind: string; readonly doc: string; readonly label: string };

/** One keyword's candidate drawings, each as the real code-hover card held open, on light paper and on the dark ground. Trial pages only. */
/** `term` shows a glossary term's candidates in the same held card, its glossary line as the body. */
export default function CardInkTrial({ keyword, term }: { readonly keyword?: Keyword; readonly term?: Term }) @{
	<div class="trial">
		@for (const row of term ? TERM_ROWS[term] : ROWS[keyword ?? '@if']; key row.take) {
			<section class="take">
				<h3 class="idea">{row.heading}</h3>
				<div class="pair">
					<div class="ground light">
						<span class="tsrx-hover" tabindex={0} role="img" aria-label={row.label} data-doc-title={row.title} data-doc={row.doc}>
							<code>{row.keyword}</code>
							<span class="tsrx-tip" aria-hidden="true" data-ink={row.ink} data-take={row.take}>
								<span class="tsrx-tip-title"><span class="tsrx-tip-code">{row.keyword}</span>{row.kind}</span>
								<span class="tsrx-tip-body">{row.doc}</span>
							</span>
						</span>
					</div>
					<div class="ground theme-dark">
						<span class="tsrx-hover" tabindex={0} role="img" aria-label={row.label} data-doc-title={row.title} data-doc={row.doc}>
							<code>{row.keyword}</code>
							<span class="tsrx-tip" aria-hidden="true" data-ink={row.ink} data-take={row.take}>
								<span class="tsrx-tip-title"><span class="tsrx-tip-code">{row.keyword}</span>{row.kind}</span>
								<span class="tsrx-tip-body">{row.doc}</span>
							</span>
						</span>
					</div>
				</div>
			</section>
		}
		<style>
			.take {
				margin-block: 1.5rem 2.5rem;
			}

			.idea {
				margin-block-end: 0.75rem;
				font-size: var(--step-0);
			}

			.pair {
				display: flex;
				flex-wrap: wrap;
				gap: 1rem;
			}

			/* The tip tokens resolve their ink on the root, so the dark preview names them again for its own ink. */
			.theme-dark {
				--tip-border: 1.5px solid var(--ink);
			}

			.ground {
				padding: 1rem;
				border-radius: 12px;
				background: var(--paper);
				color: var(--ink);
			}

			.tsrx-hover {
				display: flex;
				flex-direction: column;
				gap: 0.6rem;
				border-bottom: 0;
			}

			.tsrx-hover > code {
				align-self: start;
			}

			.tsrx-tip {
				display: block;
				position: relative;
				inset: auto;
				margin: 0;
				animation: none;
			}

			.tsrx-tip[data-take='pending-1'] > .tsrx-tip-title::before,
			.tsrx-tip[data-take='pending-1']::after {
				mask-image: url(/card-ink/trial/pending-1.svg);
			}

			.tsrx-tip[data-take='pending-2'] > .tsrx-tip-title::before,
			.tsrx-tip[data-take='pending-2']::after {
				mask-image: url(/card-ink/trial/pending-2.svg);
			}

			.tsrx-tip[data-take='pending-3'] > .tsrx-tip-title::before,
			.tsrx-tip[data-take='pending-3']::after {
				mask-image: url(/card-ink/trial/pending-3.svg);
			}

			.tsrx-tip[data-take='pending-4'] > .tsrx-tip-title::before,
			.tsrx-tip[data-take='pending-4']::after {
				mask-image: url(/card-ink/trial/pending-4.svg);
			}

			.tsrx-tip[data-take='try-1'] > .tsrx-tip-title::before,
			.tsrx-tip[data-take='try-1']::after {
				mask-image: url(/card-ink/trial/try-1.svg);
			}

			.tsrx-tip[data-take='try-2'] > .tsrx-tip-title::before,
			.tsrx-tip[data-take='try-2']::after {
				mask-image: url(/card-ink/trial/try-2.svg);
			}

			.tsrx-tip[data-take='try-3'] > .tsrx-tip-title::before,
			.tsrx-tip[data-take='try-3']::after {
				mask-image: url(/card-ink/trial/try-3.svg);
			}

			.tsrx-tip[data-take='try-4'] > .tsrx-tip-title::before,
			.tsrx-tip[data-take='try-4']::after {
				mask-image: url(/card-ink/trial/try-4.svg);
			}

			.tsrx-tip[data-take='catch-1'] > .tsrx-tip-title::before,
			.tsrx-tip[data-take='catch-1']::after {
				mask-image: url(/card-ink/trial/catch-1.svg);
			}

			.tsrx-tip[data-take='catch-2'] > .tsrx-tip-title::before,
			.tsrx-tip[data-take='catch-2']::after {
				mask-image: url(/card-ink/trial/catch-2.svg);
			}

			.tsrx-tip[data-take='catch-3'] > .tsrx-tip-title::before,
			.tsrx-tip[data-take='catch-3']::after {
				mask-image: url(/card-ink/trial/catch-3.svg);
			}

			.tsrx-tip[data-take='catch-4'] > .tsrx-tip-title::before,
			.tsrx-tip[data-take='catch-4']::after {
				mask-image: url(/card-ink/trial/catch-4.svg);
			}

			.tsrx-tip[data-take='block-1'] > .tsrx-tip-title::before,
			.tsrx-tip[data-take='block-1']::after {
				mask-image: url(/card-ink/trial/block-1.svg);
			}

			.tsrx-tip[data-take='block-2'] > .tsrx-tip-title::before,
			.tsrx-tip[data-take='block-2']::after {
				mask-image: url(/card-ink/trial/block-2.svg);
			}

			.tsrx-tip[data-take='if-1'] > .tsrx-tip-title::before,
			.tsrx-tip[data-take='if-1']::after {
				mask-image: url(/card-ink/trial/if-1.svg);
			}

			.tsrx-tip[data-take='if-2'] > .tsrx-tip-title::before,
			.tsrx-tip[data-take='if-2']::after {
				mask-image: url(/card-ink/trial/if-2.svg);
			}

			.tsrx-tip[data-take='else-1'] > .tsrx-tip-title::before,
			.tsrx-tip[data-take='else-1']::after {
				mask-image: url(/card-ink/trial/else-1.svg);
			}

			.tsrx-tip[data-take='else-2'] > .tsrx-tip-title::before,
			.tsrx-tip[data-take='else-2']::after {
				mask-image: url(/card-ink/trial/else-2.svg);
			}

			.tsrx-tip[data-take='else-if-1'] > .tsrx-tip-title::before,
			.tsrx-tip[data-take='else-if-1']::after {
				mask-image: url(/card-ink/trial/else-if-1.svg);
			}

			.tsrx-tip[data-take='else-if-2'] > .tsrx-tip-title::before,
			.tsrx-tip[data-take='else-if-2']::after {
				mask-image: url(/card-ink/trial/else-if-2.svg);
			}

			.tsrx-tip[data-take='for-1'] > .tsrx-tip-title::before,
			.tsrx-tip[data-take='for-1']::after {
				mask-image: url(/card-ink/trial/for-1.svg);
			}

			.tsrx-tip[data-take='for-2'] > .tsrx-tip-title::before,
			.tsrx-tip[data-take='for-2']::after {
				mask-image: url(/card-ink/trial/for-2.svg);
			}

			.tsrx-tip[data-take='empty-1'] > .tsrx-tip-title::before,
			.tsrx-tip[data-take='empty-1']::after {
				mask-image: url(/card-ink/trial/empty-1.svg);
			}

			.tsrx-tip[data-take='empty-2'] > .tsrx-tip-title::before,
			.tsrx-tip[data-take='empty-2']::after {
				mask-image: url(/card-ink/trial/empty-2.svg);
			}

			.tsrx-tip[data-take='switch-1'] > .tsrx-tip-title::before,
			.tsrx-tip[data-take='switch-1']::after {
				mask-image: url(/card-ink/trial/switch-1.svg);
			}

			.tsrx-tip[data-take='switch-2'] > .tsrx-tip-title::before,
			.tsrx-tip[data-take='switch-2']::after {
				mask-image: url(/card-ink/trial/switch-2.svg);
			}

			.tsrx-tip[data-take='case-1'] > .tsrx-tip-title::before,
			.tsrx-tip[data-take='case-1']::after {
				mask-image: url(/card-ink/trial/case-1.svg);
			}

			.tsrx-tip[data-take='case-2'] > .tsrx-tip-title::before,
			.tsrx-tip[data-take='case-2']::after {
				mask-image: url(/card-ink/trial/case-2.svg);
			}

			.tsrx-tip[data-take='default-1'] > .tsrx-tip-title::before,
			.tsrx-tip[data-take='default-1']::after {
				mask-image: url(/card-ink/trial/default-1.svg);
			}

			.tsrx-tip[data-take='default-2'] > .tsrx-tip-title::before,
			.tsrx-tip[data-take='default-2']::after {
				mask-image: url(/card-ink/trial/default-2.svg);
			}

			.tsrx-tip[data-take='term-state-1'] > .tsrx-tip-title::before,
			.tsrx-tip[data-take='term-state-1']::after {
				mask-image: url(/card-ink/trial/term-state-1.svg);
			}

			.tsrx-tip[data-take='term-state-2'] > .tsrx-tip-title::before,
			.tsrx-tip[data-take='term-state-2']::after {
				mask-image: url(/card-ink/trial/term-state-2.svg);
			}

			.tsrx-tip[data-take='term-computed-1'] > .tsrx-tip-title::before,
			.tsrx-tip[data-take='term-computed-1']::after {
				mask-image: url(/card-ink/trial/term-computed-1.svg);
			}

			.tsrx-tip[data-take='term-computed-2'] > .tsrx-tip-title::before,
			.tsrx-tip[data-take='term-computed-2']::after {
				mask-image: url(/card-ink/trial/term-computed-2.svg);
			}

			.tsrx-tip[data-take='term-prop-1'] > .tsrx-tip-title::before,
			.tsrx-tip[data-take='term-prop-1']::after {
				mask-image: url(/card-ink/trial/term-prop-1.svg);
			}

			.tsrx-tip[data-take='term-prop-2'] > .tsrx-tip-title::before,
			.tsrx-tip[data-take='term-prop-2']::after {
				mask-image: url(/card-ink/trial/term-prop-2.svg);
			}

			.tsrx-tip[data-take='term-handle-1'] > .tsrx-tip-title::before,
			.tsrx-tip[data-take='term-handle-1']::after {
				mask-image: url(/card-ink/trial/term-handle-1.svg);
			}

			.tsrx-tip[data-take='term-handle-2'] > .tsrx-tip-title::before,
			.tsrx-tip[data-take='term-handle-2']::after {
				mask-image: url(/card-ink/trial/term-handle-2.svg);
			}

			.tsrx-tip[data-take='term-storage-1'] > .tsrx-tip-title::before,
			.tsrx-tip[data-take='term-storage-1']::after {
				mask-image: url(/card-ink/trial/term-storage-1.svg);
			}

			.tsrx-tip[data-take='term-storage-2'] > .tsrx-tip-title::before,
			.tsrx-tip[data-take='term-storage-2']::after {
				mask-image: url(/card-ink/trial/term-storage-2.svg);
			}

			.tsrx-tip[data-take='term-shared-1'] > .tsrx-tip-title::before,
			.tsrx-tip[data-take='term-shared-1']::after {
				mask-image: url(/card-ink/trial/term-shared-1.svg);
			}

			.tsrx-tip[data-take='term-shared-2'] > .tsrx-tip-title::before,
			.tsrx-tip[data-take='term-shared-2']::after {
				mask-image: url(/card-ink/trial/term-shared-2.svg);
			}

			.tsrx-tip[data-take='term-route-1'] > .tsrx-tip-title::before,
			.tsrx-tip[data-take='term-route-1']::after {
				mask-image: url(/card-ink/trial/term-route-1.svg);
			}

			.tsrx-tip[data-take='term-route-2'] > .tsrx-tip-title::before,
			.tsrx-tip[data-take='term-route-2']::after {
				mask-image: url(/card-ink/trial/term-route-2.svg);
			}

			.tsrx-tip[data-take='term-slug-1'] > .tsrx-tip-title::before,
			.tsrx-tip[data-take='term-slug-1']::after {
				mask-image: url(/card-ink/trial/term-slug-1.svg);
			}

			.tsrx-tip[data-take='term-slug-2'] > .tsrx-tip-title::before,
			.tsrx-tip[data-take='term-slug-2']::after {
				mask-image: url(/card-ink/trial/term-slug-2.svg);
			}

			.tsrx-tip[data-take='term-stream-1'] > .tsrx-tip-title::before,
			.tsrx-tip[data-take='term-stream-1']::after {
				mask-image: url(/card-ink/trial/term-stream-1.svg);
			}

			.tsrx-tip[data-take='term-stream-2'] > .tsrx-tip-title::before,
			.tsrx-tip[data-take='term-stream-2']::after {
				mask-image: url(/card-ink/trial/term-stream-2.svg);
			}

			.tsrx-tip[data-take='term-chunk-1'] > .tsrx-tip-title::before,
			.tsrx-tip[data-take='term-chunk-1']::after {
				mask-image: url(/card-ink/trial/term-chunk-1.svg);
			}

			.tsrx-tip[data-take='term-chunk-2'] > .tsrx-tip-title::before,
			.tsrx-tip[data-take='term-chunk-2']::after {
				mask-image: url(/card-ink/trial/term-chunk-2.svg);
			}

			.tsrx-tip[data-take='term-payload-1'] > .tsrx-tip-title::before,
			.tsrx-tip[data-take='term-payload-1']::after {
				mask-image: url(/card-ink/trial/term-payload-1.svg);
			}

			.tsrx-tip[data-take='term-payload-2'] > .tsrx-tip-title::before,
			.tsrx-tip[data-take='term-payload-2']::after {
				mask-image: url(/card-ink/trial/term-payload-2.svg);
			}

			.tsrx-tip[data-take='term-resume-1'] > .tsrx-tip-title::before,
			.tsrx-tip[data-take='term-resume-1']::after {
				mask-image: url(/card-ink/trial/term-resume-1.svg);
			}

			.tsrx-tip[data-take='term-resume-2'] > .tsrx-tip-title::before,
			.tsrx-tip[data-take='term-resume-2']::after {
				mask-image: url(/card-ink/trial/term-resume-2.svg);
			}

			.tsrx-tip[data-take='term-compile-1'] > .tsrx-tip-title::before,
			.tsrx-tip[data-take='term-compile-1']::after {
				mask-image: url(/card-ink/trial/term-compile-1.svg);
			}

			.tsrx-tip[data-take='term-compile-2'] > .tsrx-tip-title::before,
			.tsrx-tip[data-take='term-compile-2']::after {
				mask-image: url(/card-ink/trial/term-compile-2.svg);
			}

			.tsrx-tip[data-take='term-analyzer-1'] > .tsrx-tip-title::before,
			.tsrx-tip[data-take='term-analyzer-1']::after {
				mask-image: url(/card-ink/trial/term-analyzer-1.svg);
			}

			.tsrx-tip[data-take='term-analyzer-2'] > .tsrx-tip-title::before,
			.tsrx-tip[data-take='term-analyzer-2']::after {
				mask-image: url(/card-ink/trial/term-analyzer-2.svg);
			}

			.tsrx-tip[data-take='term-preset-1'] > .tsrx-tip-title::before,
			.tsrx-tip[data-take='term-preset-1']::after {
				mask-image: url(/card-ink/trial/term-preset-1.svg);
			}

			.tsrx-tip[data-take='term-preset-2'] > .tsrx-tip-title::before,
			.tsrx-tip[data-take='term-preset-2']::after {
				mask-image: url(/card-ink/trial/term-preset-2.svg);
			}

			.tsrx-tip[data-take='if-3'] > .tsrx-tip-title::before,
			.tsrx-tip[data-take='if-3']::after {
				mask-image: url(/card-ink/trial/if-3.svg);
			}

			.tsrx-tip[data-take='if-4'] > .tsrx-tip-title::before,
			.tsrx-tip[data-take='if-4']::after {
				mask-image: url(/card-ink/trial/if-4.svg);
			}

			.tsrx-tip[data-take='for-3'] > .tsrx-tip-title::before,
			.tsrx-tip[data-take='for-3']::after {
				mask-image: url(/card-ink/trial/for-3.svg);
			}

			.tsrx-tip[data-take='for-4'] > .tsrx-tip-title::before,
			.tsrx-tip[data-take='for-4']::after {
				mask-image: url(/card-ink/trial/for-4.svg);
			}

			.tsrx-tip[data-take='block-3'] > .tsrx-tip-title::before,
			.tsrx-tip[data-take='block-3']::after {
				mask-image: url(/card-ink/trial/block-3.svg);
			}

			.tsrx-tip[data-take='block-4'] > .tsrx-tip-title::before,
			.tsrx-tip[data-take='block-4']::after {
				mask-image: url(/card-ink/trial/block-4.svg);
			}

			.tsrx-tip[data-take='term-prop-3'] > .tsrx-tip-title::before,
			.tsrx-tip[data-take='term-prop-3']::after {
				mask-image: url(/card-ink/trial/term-prop-3.svg);
			}

			.tsrx-tip[data-take='term-prop-4'] > .tsrx-tip-title::before,
			.tsrx-tip[data-take='term-prop-4']::after {
				mask-image: url(/card-ink/trial/term-prop-4.svg);
			}

			.tsrx-tip[data-take='term-handle-3'] > .tsrx-tip-title::before,
			.tsrx-tip[data-take='term-handle-3']::after {
				mask-image: url(/card-ink/trial/term-handle-3.svg);
			}

			.tsrx-tip[data-take='term-handle-4'] > .tsrx-tip-title::before,
			.tsrx-tip[data-take='term-handle-4']::after {
				mask-image: url(/card-ink/trial/term-handle-4.svg);
			}
		</style>
	</div>
}
