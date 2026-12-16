import { computed, state } from '@markless/core';
import Proposals from '../components/agent/proposals.tsrx';
import LoadProblem from '../components/load-problem.tsrx';
import StaleNotice from '../components/stale-notice.tsrx';
import TaskList from '../components/tasks/list.tsrx';
import { loadAgentWork } from '../lib/agent/load.ts';
import { isCheckOut } from '../lib/checks-out.ts';

export default function AgentPage() @{
	let polls = state(0);
	let now = state(Date.now());

	const work = computed(async ({ signal }) => {
		polls;
		return await loadAgentWork(signal);
	});

	<main
		class="page"
		attach={() => {
			const timer = setInterval(() => {
				now = Date.now();
				if (document.hidden || isCheckOut('agent')) return;
				polls++;
			}, 3000);
			return () => clearInterval(timer);
		}}
		onIdle={() => {}}
	>
		<h1>Agent</h1>
		@try {
			<div>
				<StaleNotice loadedAt={work.loadedAt} now={now} />
				<Proposals proposals={work.proposals} />
				<TaskList title="Agent runs queued" tasks={work.pending} checkedAt={work.loadedAt} />
				<TaskList title="Agent runs that failed" tasks={work.failed} checkedAt={work.loadedAt} />
			</div>
		} @pending {
			<p>Loading what the agent is doing</p>
		} @catch (error, reset) {
			<LoadProblem what="the agent's work" retry={reset} />
		}
	</main>
}
