import { computed } from '@markless/core';
import NameList from '../components/name-list.tsrx';

export default function SettleFailureInline() @{
	// Settles in microtasks, so always before the first-flush deadline timer.
	const data = computed(async () => ({ title: 'Names' }));
	<main>
		@try {
			// @ts-expect-error names is left out on purpose
			<NameList title={data.title} />
		} @pending {
			<p>loading</p>
		} @catch {
			<p>failed</p>
		}
	</main>
}
