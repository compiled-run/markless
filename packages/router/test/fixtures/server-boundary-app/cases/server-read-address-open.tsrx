import { computed } from '@markless/core';
import type { PageProps } from '@markless/router';
import { openEntry } from '../server/pages.ts';

export default function AddressOpen({ url }: PageProps) @{
	const entry = computed(async () => openEntry(url.searchParams.get('open')));

	<main>
		@try {
			<p data-entry>{entry}</p>
		} @pending {
			<p>Loading</p>
		}
		<a data-open href="/server-read-address-open?open=b">{'Open b'}</a>
	</main>
}
