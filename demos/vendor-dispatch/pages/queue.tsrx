import { computed } from '@markless/core';
import type { PageProps } from '@markless/router';
import LoadProblem from '../components/load-problem.tsrx';
import TaskSection from '../components/task-section.tsrx';
import { loadQueue } from '../lib/load-tasks.ts';
import { runOutcome } from '../lib/run-outcome.ts';

export default function QueuePage({ url }: PageProps) @{
	const queue = computed(async ({ signal }) => await loadQueue(signal));

	<main class="page">
		<h1>Queue</h1>
		@try {
			<div>
			<form class="run" method="post" action="/api/tasks/run">
				<style>
					.run {
						display: flex;
						flex-wrap: wrap;
						gap: 12px;
						align-items: center;
						margin-bottom: 16px;
					}
					.outcome {
						margin: 0;
					}
				</style>
				<button type="submit">Run next task</button>
				<p class="outcome" role="status">{runOutcome(url.searchParams.get('ran'), queue)}</p>
			</form>
			<TaskSection title="Pending" tasks={queue.pending} checkedAt={queue.checkedAt} />
			<TaskSection title="Failed" tasks={queue.failed} checkedAt={queue.checkedAt} />
			<TaskSection title="Done" tasks={queue.done} checkedAt={queue.checkedAt} />
			</div>
		} @pending {
			<p>Loading the queue</p>
		} @catch (error, reset) {
			<LoadProblem what="the queue" retry={reset} />
		}
	</main>
}
