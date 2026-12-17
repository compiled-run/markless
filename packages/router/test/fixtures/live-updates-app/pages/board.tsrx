import { computed } from '@markless/core';
import { loadJob } from '../lib/job.ts';

export default function Board() @{
	const job = computed(async ({ signal }) => loadJob('board', signal));

	<main data-page="board">
		@try {
			<p data-count>{job.count}</p>
		} @pending {
			<p data-pending>loading</p>
		} @catch {
			<p data-failed>failed</p>
		}
	</main>
}
