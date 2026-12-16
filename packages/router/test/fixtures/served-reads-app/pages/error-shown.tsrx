import { computed } from '@markless/core';
import { loadFailing } from '../src/rows.ts';

export default function ErrorShownPage() @{
	const report = computed(async () => loadFailing());

	<main>
		@try {
			<p data-report>{report}</p>
		} @pending {
			<p>Loading</p>
		} @catch (error) {
			<p data-failed>{error.message}</p>
		}
	</main>
}
