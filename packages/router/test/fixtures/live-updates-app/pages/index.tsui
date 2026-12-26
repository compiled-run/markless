import { computed, state } from '@markless/core';
import { Link } from '@markless/router';
import { loadJob } from '../lib/job.ts';

export default function Refetched() @{
	let version = state(0);
	const job = computed(async ({ signal }) => {
		version;
		return loadJob('refetched', signal);
	});

	<main
		data-page="refetched"
		attach={() => {
			const source = new EventSource('/api/events/refetched');
			source.onmessage = (event) => (version = Number(event.data));
			return () => source.close();
		}}
		onIdle={() => {}}
	>
		@try {
			<p data-count>{job.count}</p>
		} @pending {
			<p data-pending>loading</p>
		} @catch {
			<p data-failed>failed</p>
		}
		<Link href="/away" data-nav="away">Away</Link>
	</main>
}
