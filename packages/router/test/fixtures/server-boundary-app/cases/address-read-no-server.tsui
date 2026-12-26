import { computed } from '@markless/core';
import type { PageProps } from '@markless/router';

export default function AddressNoServer({ url }: PageProps) @{
	const rows = computed(async () => [url.searchParams.get('page') ?? '1']);

	<main>
		@try {
			<p data-rows>{rows.length}</p>
		} @pending {
			<p>Loading</p>
		}
		<a href="/address-read-no-server?page=2">{'Two'}</a>
	</main>
}
