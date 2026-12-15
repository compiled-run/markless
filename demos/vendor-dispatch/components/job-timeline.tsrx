import { computed } from '@markless/core';
import { decisionCandidates, decisionReason, eventTitle, movedText } from '../lib/event-text.ts';
import { formatDistance, formatMoney, formatTime } from '../lib/format.ts';
import type { JobEvent } from '../lib/jobs.ts';
import type { CandidateEvidence } from '../lib/quotes.ts';

export default function JobTimeline({ events }: { readonly events: readonly JobEvent[] }) @{
	const newestFirst = computed(() => events.toReversed());

	<ol class="timeline" aria-label="Timeline">
		<style>
			.timeline {
				margin: 0;
				padding: 0;
				list-style: none;
			}
			.event {
				padding: 10px 0;
				border-bottom: 1px solid #e4e4e4;
			}
			.heading {
				display: flex;
				gap: 12px;
				margin: 0;
			}
			.when {
				color: #555;
			}
			.detail {
				margin: 4px 0 0;
			}
		</style>
		@for (const event of newestFirst; key event.id) {
			<li class="event">
				<p class="heading">
					<strong>{eventTitle(event)}</strong>
					<span>{event.actor}</span>
					<time class="when" datetime={event.createdAt.toISOString()}>
						{formatTime(event.createdAt)}
					</time>
				</p>
				@switch (event.kind) {
					@case 'agent_decision': {
						<div class="detail">
							<p>{decisionReason(event)}</p>
							<ul>
								@for (const candidate of decisionCandidates(event); key candidate.quoteId) {
									<li>{candidateText(candidate)}</li>
								}
							</ul>
						</div>
					}
					@default: {
						<p class="detail">{movedText(event)}</p>
					}
				}
			</li>
		}
	</ol>
}

function candidateText(candidate: CandidateEvidence): string {
	const price = formatMoney(candidate.amountCents);
	const distance = formatDistance(candidate.distanceKm);
	const outcome = candidate.lostBecause ?? 'chosen';
	return `${candidate.vendorName}, ${price}, ${distance}: ${outcome}`;
}
