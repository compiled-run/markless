import { element, state } from '@markless/core';
import type { AgentProposal } from '../../lib/agent/runs.ts';
import Proposal from './proposal.tsrx';

export default function Proposals({ proposals }: { readonly proposals: readonly AgentProposal[] }) @{
	let decisionSending = state(false);
	let announcement = state('');
	const heading = element<HTMLHeadingElement>();

	function sendingChanged(sending: boolean) {
		decisionSending = sending;
	}

	function focusProposals() {
		heading?.focus();
	}

	function announce(text: string) {
		announcement = text;
	}

	<section class="proposals" aria-labelledby={heading}>
		<style>
			.proposals > ul {
				margin: 0;
				padding: 0;
				list-style: none;
			}
		</style>

		<h2 el={heading} tabindex={-1}>Waiting for your approval</h2>
		<p role="status">{announcement}</p>
		<ul>
			@for (const proposal of proposals; key proposal.quoteId) {
				<Proposal
					jobId={proposal.jobId}
					title={proposal.title}
					reason={proposal.reason}
					confidence={proposal.confidence}
					decidedBy={proposal.decidedBy}
					quoteId={proposal.quoteId}
					vendorName={proposal.vendorName}
					amountCents={proposal.amountCents}
					decisionSending={decisionSending}
					onSending={sendingChanged}
					returnFocus={focusProposals}
					announce={announce}
				/>
			} @empty {
				<li>Nothing is waiting for you.</li>
			}
		</ul>
	</section>
}
