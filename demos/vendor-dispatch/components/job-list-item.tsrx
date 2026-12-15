import { Link } from '@markless/router';
import type { JobState } from '../lib/jobs.ts';
import JobStateBadge from './job-state-badge.tsrx';

type JobListItemProps = {
	readonly id: number;
	readonly title: string;
	readonly siteName: string;
	readonly trade: string;
	readonly state: JobState;
};

export default function JobListItem({ id, title, siteName, trade, state }: JobListItemProps) @{
	<li class="job">
		<style>
			.job {
				display: grid;
				grid-template-columns: 1fr 12rem 8rem 10rem;
				gap: 12px;
				align-items: center;
				padding: 10px 0;
				border-bottom: 1px solid #e4e4e4;
			}
		</style>
		<Link href="/jobs/[id]" params={{ id: String(id) }}>
			{title}
		</Link>
		<span>{siteName}</span>
		<span>{trade}</span>
		<JobStateBadge state={state} />
	</li>
}
