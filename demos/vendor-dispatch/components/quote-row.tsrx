import { computed, state } from '@markless/core';
import { formatDistance, formatMoney } from '../lib/format.ts';
import type { JobState } from '../lib/jobs.ts';
import { type QuoteOutcome, sendQuoteDecision } from '../lib/quote-decisions.ts';
import type { QuoteStatus } from '../lib/quotes.ts';

type QuoteRowProps = {
	readonly id: number;
	readonly vendorName: string;
	readonly amountCents: number;
	readonly distanceKm: number;
	readonly status: QuoteStatus;
	readonly jobState: JobState;
};

export default function QuoteRow({
	id,
	vendorName,
	amountCents,
	distanceKm,
	status,
	jobState,
}: QuoteRowProps) @{
	let guess = state<QuoteOutcome | null>(null);
	let presses = state(0);

	const shownStatus = computed(() => guess ?? status);
	const decidable = computed(() => jobState === 'awaiting_approval' && status === 'pending');

	async function decide(outcome: QuoteOutcome) {
		presses += 1;
		const thisPress = presses;
		guess = outcome;
		try {
			await sendQuoteDecision(id, outcome);
		} finally {
			if (presses === thisPress) guess = null;
		}
	}

	<li class="quote">
		<style>
			.quote {
				padding: 10px 0;
				border-bottom: 1px solid #e4e4e4;
			}
			.offer {
				display: grid;
				grid-template-columns: 1fr 7rem 6rem 7rem 11rem;
				gap: 12px;
				align-items: center;
			}
			.actions {
				display: flex;
				gap: 8px;
			}
			.status[data-status='approved'] {
				color: #17663a;
			}
			.status[data-status='rejected'] {
				color: #a01818;
			}
			.problem {
				display: flex;
				gap: 12px;
				align-items: center;
				color: #a01818;
			}
		</style>
		@try {
			<div class="offer">
				<span>{vendorName}</span>
				<span>{formatMoney(amountCents)}</span>
				<span>{formatDistance(distanceKm)}</span>
				<span class="status" data-status={shownStatus}>{shownStatus}</span>
				<span class="actions">
					@if (decidable) {
						<>
							<button type="button" onClick={() => decide('approved')}>Approve</button>
							<button type="button" onClick={() => decide('rejected')}>Reject</button>
						</>
					}
				</span>
			</div>
		} @catch (error, reset) {
			<p class="problem" role="alert">
				{error.message}
				<button type="button" onClick={reset}>Dismiss</button>
			</p>
		}
	</li>
}
