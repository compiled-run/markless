import { computed } from '@markless/core';
import { loadTally } from '../lib/desk.ts';

export default function Tally() @{
	const entries = computed(async () => loadTally());

	<aside>
		@try {
			<p data-tally>{entries} entries</p>
		} @pending {
			<p data-pending>counting</p>
		}
	</aside>
}
