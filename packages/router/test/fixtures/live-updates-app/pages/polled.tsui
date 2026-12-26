import { computed, state } from '@markless/core';
import { Link } from '@markless/router';
import { loadJob } from '../lib/job.ts';

export default function Polled() @{
	let tick = state(0);
	const job = computed(async ({ signal }) => {
		tick;
		return loadJob('polled', signal);
	});

	<main
		data-page="polled"
		attach={() => {
			const timer = setInterval(() => tick++, 100);
			return () => clearInterval(timer);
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
