import { computed, state } from '@markless/core';
import { Link } from '@markless/router';
import { loadJob } from '../lib/job.ts';

export default function Pushed() @{
	let pushed = state(-1);
	const job = computed(async ({ signal }) => loadJob('pushed', signal));

	<main
		data-page="pushed"
		attach={() => {
			const source = new EventSource('/api/events/pushed');
			source.onmessage = (event) => (pushed = Number(event.data));
			return () => source.close();
		}}
		onIdle={() => {}}
	>
		@try {
			<p data-count>{pushed < 0 ? job.count : pushed}</p>
		} @pending {
			<p data-pending>loading</p>
		} @catch {
			<p data-failed>failed</p>
		}
		<Link href="/away" data-nav="away">Away</Link>
	</main>
}
