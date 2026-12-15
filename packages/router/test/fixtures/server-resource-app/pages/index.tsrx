import { computed } from '@markless/core';
import { loadResource } from '../src/resource.ts';

export default function Home() @{
	const shown = computed(async () => loadResource());

	<main>
		@try {
			<p data-resource>{shown}</p>
		} @pending {
			<p>Loading</p>
		}
	</main>
}
