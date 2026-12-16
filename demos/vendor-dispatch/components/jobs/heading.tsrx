import { computed } from '@markless/core';
import { assignmentText, priorityLabels } from '../../lib/jobs/text.ts';
import type { JobPriority, JobState } from '../../lib/jobs/jobs.ts';
import type { AssignmentStatus } from '../../lib/quotes/quotes.ts';
import JobStateBadge from './state-badge.tsrx';

type JobHeadingProps = {
	readonly title: string;
	readonly description: string | null;
	readonly priority: JobPriority | null;
	readonly siteName: string;
	readonly trade: string;
	readonly state: JobState;
	readonly assignedTo: string | null;
	readonly assignmentStatus: AssignmentStatus | null;
};

export default function JobHeading({
	title,
	description,
	priority,
	siteName,
	trade,
	state,
	assignedTo,
	assignmentStatus,
}: JobHeadingProps) @{
	const assignment = computed(() => {
		if (assignedTo === null || assignmentStatus === null) return '';
		return assignmentText(assignedTo, assignmentStatus);
	});

	<header class="heading">
		<style>
			.heading {
				margin-bottom: 24px;
			}
			.facts {
				display: flex;
				flex-wrap: wrap;
				gap: 4px 16px;
				align-items: center;
				margin: 0;
				color: #444;
			}
			.description {
				margin: 8px 0 0;
			}
		</style>

		<h1>{title}</h1>
		<p class="facts">
			<span>{siteName}</span>
			<span>{trade}</span>
			@if (priority !== null) {
				<span>Priority: {priorityLabels[priority]}</span>
			}
			<JobStateBadge state={state} />
			@if (assignment !== '') {
				<span>{assignment}</span>
			}
		</p>
		@if (description !== null) {
			<p class="description">{description}</p>
		}
	</header>
}
