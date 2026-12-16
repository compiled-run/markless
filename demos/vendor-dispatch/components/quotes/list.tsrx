import { element, state } from '@markless/core';
import type { JobState } from '../../lib/jobs/jobs.ts';
import type { QuoteOffer } from '../../lib/quotes/quotes.ts';
import Quote from './quote.tsrx';

type QuoteListProps = {
	readonly quotes: readonly QuoteOffer[];
	readonly jobState: JobState;
};

export default function QuoteList({ quotes, jobState }: QuoteListProps) @{
	let decisionSending = state(false);
	let announcement = state('');
	const heading = element<HTMLHeadingElement>();

	function sendingChanged(sending: boolean) {
		decisionSending = sending;
	}

	function focusQuotes() {
		heading?.focus();
	}

	function announce(text: string) {
		announcement = text;
	}

	<section class="quotes" aria-labelledby={heading}>
		<style>
			.quotes ul {
				margin: 0;
				padding: 0;
				list-style: none;
			}
		</style>

		<h2 el={heading} tabindex={-1}>Quotes</h2>
		<p role="status">{announcement}</p>
		<ul>
			@for (const quote of quotes; key quote.id) {
				<Quote
					id={quote.id}
					vendorName={quote.vendorName}
					amountCents={quote.amountCents}
					distanceKm={quote.distanceKm}
					status={quote.status}
					jobState={jobState}
					decisionSending={decisionSending}
					onSending={sendingChanged}
					returnFocus={focusQuotes}
					announce={announce}
				/>
			} @empty {
				<li>No quotes yet.</li>
			}
		</ul>
	</section>
}
