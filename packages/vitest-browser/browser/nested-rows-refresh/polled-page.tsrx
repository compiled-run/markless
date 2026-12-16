import { computed, state } from '@markless/core';
import History from './history.tsrx';
import { loadEntries, loadRuns } from './load.ts';
import Summary from './summary.tsrx';

export default function PolledPage() @{
	let polls = state(0);
	const detail = computed(async () => {
		polls;
		return await loadEntries();
	});
	const runs = computed(async () => {
		polls;
		return await loadRuns();
	});
	<main>
		<button id="poll" onClick={() => polls++}>poll</button>
		@try {
			<article>
				<Summary loadedAt={detail.loadedAt} runs={runs.count} />
				<History entries={detail.entries} />
			</article>
		} @pending {
			<p>Loading</p>
		}
	</main>
}
