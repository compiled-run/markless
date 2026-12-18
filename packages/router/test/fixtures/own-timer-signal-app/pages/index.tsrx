import { computed } from '@markless/core';
import { loadTicks } from '../ticks.ts';

export default function Home() @{
	const ticks = computed(async () => loadTicks());

	<main data-page="home">
		@try {
			<p data-ticks>{ticks.count}</p>
		} @pending {
			<p>loading</p>
		}
	</main>
}
