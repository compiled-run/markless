import { computed } from '@markless/core';
import { Link } from '@markless/router';
import { waitingOn } from '../../lib/agent/text.ts';
import type { JobState } from '../../lib/jobs/jobs.ts';
import JobStateBadge from './state-badge.tsrx';

type JobProps = {
	readonly id: number;
	readonly title: string;
	readonly siteName: string;
	readonly trade: string;
	readonly state: JobState;
};

export default function Job({ id, title, siteName, trade, state }: JobProps) @{
	const waiting = computed(() => waitingOn(state));

	<li class="job">
		<style>
			.job {
				display: flex;
				flex-wrap: wrap;
				gap: 4px 16px;
				align-items: center;
				padding: 10px 0;
				border-bottom: 1px solid #d0d0d0;
			}
			.waiting {
				padding: 2px 8px;
				border: 1px solid #6b4b00;
				border-radius: 999px;
				color: #6b4b00;
				font-size: 0.85rem;
			}
			.title {
				flex: 1 1 16rem;
				min-width: 0;
			}
		</style>

		<span class="title">
			<Link href="/jobs/[id]" params={{ id: String(id) }}>
				{title}
			</Link>
		</span>
		<span>{siteName}</span>
		<span>{trade}</span>
		<JobStateBadge state={state} />
		@if (waiting !== '') {
			<span class="waiting">{waiting}</span>
		}
	</li>
}
