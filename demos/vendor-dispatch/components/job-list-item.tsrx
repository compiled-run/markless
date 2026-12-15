import { Link } from '@markless/router';
import type { JobSummary } from '../lib/jobs.ts';
import JobStateBadge from './job-state-badge.tsrx';

export default function JobListItem({ job }: { readonly job: JobSummary }) @{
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
		<Link href="/jobs/[id]" params={{ id: String(job.id) }}>
			{job.title}
		</Link>
		<span>{job.siteName}</span>
		<span>{job.trade}</span>
		<JobStateBadge state={job.state} />
	</li>
}
