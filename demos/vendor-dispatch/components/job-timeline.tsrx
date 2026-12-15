import { computed, state } from '@markless/core';
import { decisionCandidates, decisionReason, eventTitle, movedText } from '../lib/event-text.ts';
import { formatDistance, formatMoney, formatTime } from '../lib/format.ts';
import type { JobEvent } from '../lib/jobs.ts';
import { loadOlderEvents } from '../lib/load-events.ts';
import type { CandidateEvidence } from '../lib/quotes.ts';

type JobTimelineProps = {
	readonly jobId: number;
	readonly events: readonly JobEvent[];
	readonly olderEventsBefore: number | null;
};

export default function JobTimeline({ jobId, events, olderEventsBefore }: JobTimelineProps) @{
	let olderEvents = state<JobEvent[]>([]);
	let nextOlder = state(olderEventsBefore);

	const newestFirst = computed(() => [...events.toReversed(), ...olderEvents]);

	async function showOlder() {
		if (nextOlder === null) return;
		const page = await loadOlderEvents(jobId, nextOlder);
		olderEvents = [...olderEvents, ...page.events.toReversed()];
		nextOlder = page.nextBefore;
	}

	<section class="history">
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
		<h2>Timeline</h2>
		<ol class="timeline" aria-label="Timeline, newest first">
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
		@if (nextOlder !== null) {
			<button type="button" onClick={showOlder}>
				Show older events
			</button>
		}
	</section>
}

function candidateText(candidate: CandidateEvidence): string {
	const price = formatMoney(candidate.amountCents);
	const distance = formatDistance(candidate.distanceKm);
	const outcome = candidate.lostBecause ?? 'chosen';
	return `${candidate.vendorName}, ${price}, ${distance}: ${outcome}`;
}
