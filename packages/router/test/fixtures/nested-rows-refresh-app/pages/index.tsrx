import { computed, state } from '@markless/core';
import Summary from '../components/summary.tsrx';
import Timeline from '../components/timeline.tsrx';
import { loadDetail, loadRuns } from '../src/history.ts';

export default function JobPage() @{
	let polls = state(0);
	const detail = computed(async () => {
		polls;
		return await loadDetail();
	});
	const runs = computed(async () => {
		polls;
		return await loadRuns();
	});
	<main
		attach={() => {
			const host = globalThis as { __poll?: () => void };
			host.__poll = () => polls++;
			return () => delete host.__poll;
		}}
		onIdle={() => {}}
	>
		<button data-poll onClick={() => polls++}>poll</button>
		@try {
			<article>
				<Summary title={detail.title} runs={runs.count} />
				<p data-loaded>{detail.loadedAt}</p>
				<Timeline entries={detail.entries} />
			</article>
		} @pending {
			<p>Loading</p>
		}
	</main>
}
