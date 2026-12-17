import { computed } from '@markless/core';
import { loadJob } from '../lib/job.ts';

export default function Deadline() @{
	const job = computed(async ({ signal }) => loadJob('deadline', signal));

	<main data-page="deadline">
		@try {
			<p data-count>{job.count}</p>
		} @pending {
			<p data-pending>loading</p>
		} @catch {
			<p data-failed>failed</p>
		}
	</main>
}
