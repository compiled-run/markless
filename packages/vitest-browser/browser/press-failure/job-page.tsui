import { computed, state } from '@markless/core';
import { decideQuote, loadJob, type QuoteStatus } from './server.ts';

export default function JobPage() @{
	const job = computed(async () => loadJob());
	let asked = state<QuoteStatus | null>(null);
	let asks = state(0);

	<main>
		@try {
			<section>
				<p data-status>{asked ?? job.quote}</p>
				<button
					data-approve
					onClick={async () => {
						const mine = ++asks;
						asked = 'approved';
						try {
							await decideQuote('approved');
						} finally {
							if (asks === mine) asked = null;
						}
					}}
				>
					Approve quote
				</button>
				<button
					data-reject
					onClick={async () => {
						const mine = ++asks;
						asked = 'rejected';
						try {
							await decideQuote('rejected');
						} finally {
							if (asks === mine) asked = null;
						}
					}}
				>
					Reject quote
				</button>
			</section>
		} @pending {
			<p data-loading>Loading job</p>
		} @catch (error, reset) {
			<p data-error>
				{error.message}
				<button data-dismiss onClick={reset}>Dismiss</button>
			</p>
		}
	</main>
}
