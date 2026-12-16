import { computed, state } from '@markless/core';
import { formatDistance, formatMoney } from '../../lib/format.ts';
import type { JobState } from '../../lib/jobs/jobs.ts';
import {
	actor,
	decisionPath,
	type QuoteOutcome,
	sendQuoteDecision,
} from '../../lib/quotes/decisions.ts';
import { decidedText, quoteStatusLabels, undoneText } from '../../lib/quotes/text.ts';
import type { QuoteStatus } from '../../lib/quotes/quotes.ts';

type QuoteProps = {
	readonly id: number;
	readonly vendorName: string;
	readonly amountCents: number;
	readonly distanceKm: number | null;
	readonly status: QuoteStatus;
	readonly jobState: JobState;
	readonly decisionSending: boolean;
	readonly onSending: (sending: boolean) => void;
	readonly returnFocus: () => void;
	readonly announce: (text: string) => void;
};

export default function Quote({
	id,
	vendorName,
	amountCents,
	distanceKm,
	status,
	jobState,
	decisionSending,
	onSending,
	returnFocus,
	announce,
}: QuoteProps) @{
	let guess = state<QuoteOutcome | null>(null);

	const shownStatus = computed(() => guess ?? status);
	const decidable = computed(() => jobState === 'awaiting_approval' && status === 'pending');

	async function approve(event: SubmitEvent) {
		event.preventDefault();
		await decide('approved');
	}

	async function reject(event: SubmitEvent) {
		event.preventDefault();
		await decide('rejected');
	}

	async function decide(outcome: QuoteOutcome) {
		if (decisionSending) return;

		const decision = { quoteId: id, outcome };
		onSending(true);
		guess = outcome;
		returnFocus();
		try {
			await sendQuoteDecision(decision);
			announce(decidedText(decision, vendorName));
		} catch (error) {
			announce(undoneText(decision, vendorName, error));
			throw error;
		} finally {
			guess = null;
			onSending(false);
		}
	}

	function dismiss(reset: () => void) {
		reset();
		returnFocus();
	}

	<li class="quote">
		<style>
			.quote {
				padding: 10px 0;
				border-bottom: 1px solid #d0d0d0;
			}
			.offer {
				display: flex;
				flex-wrap: wrap;
				gap: 4px 16px;
				align-items: center;
			}
			.vendor {
				flex: 1 1 12rem;
			}
			.status[data-status='approved'] {
				color: #17663a;
			}
			.status[data-status='rejected'] {
				color: #a01818;
			}
			.decisions {
				display: flex;
				gap: 8px;
			}
			.decisions[hidden] {
				display: none;
			}
			.problem {
				margin: 4px 0 0;
				color: #a01818;
			}
		</style>

		<div class="offer">
			<span class="vendor">{vendorName}</span>
			<span>{formatMoney(amountCents)}</span>
			@if (distanceKm !== null) {
				<span>{formatDistance(distanceKm)}</span>
			}
			<span class="status" data-status={shownStatus}>
				{quoteStatusLabels[shownStatus]}
			</span>
			@try {
				<span class="decisions" hidden={!decidable}>
					<form
						method="post"
						action={decisionPath(id, 'approved')}
						onSubmit={approve}
					>
						<input type="hidden" name="actor" value={actor} />
						<button
							type="submit"
							aria-disabled={decisionSending}
							aria-label={`Approve quote from ${vendorName}`}
						>
							Approve
						</button>
					</form>
					<form
						method="post"
						action={decisionPath(id, 'rejected')}
						onSubmit={reject}
					>
						<input type="hidden" name="actor" value={actor} />
						<button
							type="submit"
							aria-disabled={decisionSending}
							aria-label={`Reject quote from ${vendorName}`}
						>
							Reject
						</button>
					</form>
				</span>
			} @catch (error, reset) {
				<span class="problem">
					{error.message}
					<button type="button" onClick={() => dismiss(reset)}>
						Dismiss
					</button>
				</span>
			}
		</div>
	</li>
}
