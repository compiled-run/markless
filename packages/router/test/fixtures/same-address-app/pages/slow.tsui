import { computed } from '@markless/core';
import { Link } from '@markless/router';
import { serve, wait } from '../src/served.ts';

export default function Slow() @{
	const late = computed(async () => {
		await wait(1500);
		return `late ${serve('late')}`;
	});

	<main data-page="slow">
		<Link href="/slow" data-link>Again</Link>
		@try {
			<p data-late>{late}</p>
		} @pending {
			<p data-pending>Loading</p>
		}
	</main>
}
