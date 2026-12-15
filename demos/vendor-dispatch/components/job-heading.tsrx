import type { JobState } from '../lib/jobs.ts';
import JobStateBadge from './job-state-badge.tsrx';

type JobHeadingProps = {
	readonly title: string;
	readonly siteName: string;
	readonly trade: string;
	readonly state: JobState;
	readonly assignedTo: string | null;
};

export default function JobHeading({
	title,
	siteName,
	trade,
	state,
	assignedTo,
}: JobHeadingProps) @{
	<header class="heading">
		<style>
			.heading {
				margin-bottom: 24px;
			}
			.facts {
				display: flex;
				flex-wrap: wrap;
				gap: 16px;
				align-items: center;
				margin: 0;
				color: #444;
			}
		</style>
		<h1>{title}</h1>
		<p class="facts">
			<span>{siteName}</span>
			<span>{trade}</span>
			<JobStateBadge state={state} />
			@if (assignedTo !== null) {
				<span>Assigned to {assignedTo}</span>
			}
		</p>
	</header>
}
