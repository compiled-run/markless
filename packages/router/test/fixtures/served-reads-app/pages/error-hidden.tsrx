import { computed } from '@markless/core';
import { loadFailing } from '../src/rows.ts';

export default function ErrorHiddenPage() @{
	const report = computed(async () => loadFailing());

	<main>
		@try {
			<p data-report>{report}</p>
		} @pending {
			<p>Loading</p>
		} @catch {
			<p data-failed>Could not load.</p>
		}
	</main>
}
