import { Link } from '@markless/router';
import type { JobState } from '../../lib/jobs/jobs.ts';
import JobStateBadge from './state-badge.tsrx';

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
				display: flex;
				flex-wrap: wrap;
				gap: 4px 16px;
				align-items: center;
				padding: 10px 0;
				border-bottom: 1px solid #d0d0d0;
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
	</li>
}
