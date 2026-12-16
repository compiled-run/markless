import { computed } from '@markless/core';
import { Link } from '@markless/router';
import { proposalWhy } from '../../lib/agent/text.ts';
import Quote from '../quotes/quote.tsrx';

type ProposalProps = {
	readonly jobId: number;
	readonly title: string;
	readonly reason: string | null;
	readonly confidence: number | null;
	readonly decidedBy: string | null;
	readonly quoteId: number;
	readonly vendorName: string;
	readonly amountCents: number;
	readonly decisionSending: boolean;
	readonly onSending: (sending: boolean) => void;
	readonly returnFocus: () => void;
	readonly announce: (text: string) => void;
};

export default function Proposal({
	jobId,
	title,
	reason,
	confidence,
	decidedBy,
	quoteId,
	vendorName,
	amountCents,
	decisionSending,
	onSending,
	returnFocus,
	announce,
}: ProposalProps) @{
	const why = computed(() => proposalWhy(reason, confidence, decidedBy));

	<li class="proposal">
		<style>
			.proposal {
				padding: 12px 0;
				border-bottom: 1px solid #d0d0d0;
			}
			.why {
				margin: 4px 0 0;
				color: #444;
			}
			.offer {
				margin: 0;
				padding: 0;
				list-style: none;
			}
		</style>

		<Link href="/jobs/[id]" params={{ id: String(jobId) }}>
			{title}
		</Link>
		<p class="why">{why}</p>
		<ul class="offer" aria-label={`Proposed quote for ${title}`}>
			<Quote
				id={quoteId}
				vendorName={vendorName}
				amountCents={amountCents}
				distanceKm={null}
				status="pending"
				jobState="awaiting_approval"
				decisionSending={decisionSending}
				onSending={onSending}
				returnFocus={returnFocus}
				announce={announce}
			/>
		</ul>
	</li>
}
