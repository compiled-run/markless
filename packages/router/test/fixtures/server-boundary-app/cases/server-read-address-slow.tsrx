import { computed } from '@markless/core';
import type { PageProps } from '@markless/router';
import { slowPage } from '../server/pages.ts';

export default function AddressSlow({ url: address }: PageProps) @{
	const page = computed(() => Number(address.searchParams.get('page') ?? '1'));
	const shown = computed(async () => slowPage(page));

	<main>
		@try {
			<p data-shown>{shown}</p>
		} @pending {
			<p>Loading</p>
		}
		<a data-two href="/server-read-address-slow?page=2">{'Two'}</a>
		<a data-three href="/server-read-address-slow?page=3">{'Three'}</a>
	</main>
}
