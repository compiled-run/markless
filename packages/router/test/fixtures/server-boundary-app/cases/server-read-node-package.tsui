import { computed } from '@markless/core';
import { readHost } from '../server/host.ts';

export default function HostLabel() @{
	const label = computed(async () => readHost());

	<main>
		@try {
			<p data-host>{label}</p>
		} @pending {
			<p>Loading</p>
		}
	</main>
}
