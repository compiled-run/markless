import { computed } from '@markless/core';
import { Link } from '@markless/router';
import { formatTime } from '../../lib/format.ts';
import { taskJobId, taskTitle } from '../../lib/tasks/text.ts';
import type { TaskStatus } from '../../lib/tasks/tasks.ts';

type TaskRowProps = {
	readonly id: number;
	readonly type: string;
	readonly payload: Record<string, unknown>;
	readonly status: TaskStatus;
	readonly runAt: Date;
	readonly attempts: number;
	readonly lastError: string | null;
	readonly checkedAt: Date;
};

export default function TaskRow({
	id,
	type,
	payload,
	status,
	runAt,
	attempts,
	lastError,
	checkedAt,
}: TaskRowProps) @{
	const title = computed(() => taskTitle(type));
	const jobId = computed(() => taskJobId(payload));
	const due = computed(() => status === 'pending' && runAt <= checkedAt);

	<li class="task">
		<style>
			.task {
				padding: 10px 0;
				border-bottom: 1px solid #d0d0d0;
			}
			.facts {
				display: flex;
				flex-wrap: wrap;
				gap: 4px 16px;
				margin: 0;
				color: #444;
			}
			.problem {
				margin: 4px 0 0;
				color: #a01818;
			}
		</style>
		<strong>{title}</strong>
		<p class="facts">
			<span>Task {id}</span>
			<span>Runs at {formatTime(runAt)}</span>
			@if (due) {
				<span>Due now</span>
			}
			<span>Attempts: {attempts}</span>
			@if (jobId !== null) {
				<Link href="/jobs/[id]" params={{ id: String(jobId) }}>
					Job {jobId}
				</Link>
			}
		</p>
		@if (lastError !== null) {
			<p class="problem">Last error: {lastError}</p>
		}
	</li>
}
