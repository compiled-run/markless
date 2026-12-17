import { computed } from '@markless/core';
import { loadBalance } from '../lib/load.ts';

export default function Me() @{
	const balance = computed(async () => loadBalance());

	<main data-page="me">
		@try {
			<p data-balance>{balance.user}: {balance.total}</p>
		} @pending {
			<p data-pending>loading</p>
		}
	</main>
}
