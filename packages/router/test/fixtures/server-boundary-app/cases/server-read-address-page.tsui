import { computed } from '@markless/core';
import type { PageProps } from '@markless/router';
import { listPage } from '../server/pages.ts';

export default function AddressPage({ url }: PageProps) @{
	const page = computed(() => Number(url.searchParams.get('page') ?? '1'));
	const rows = computed(async () => listPage(page));

	<main>
		<p data-page>{page}</p>
		@try {
			<ul data-rows>
				@for (const row of rows; key row) {
					<li>{row}</li>
				}
			</ul>
		} @pending {
			<p>Loading</p>
		}
		<a data-prev href={`/server-read-address-page?page=${page - 1}`}>{'Previous'}</a>
		<a data-next href={`/server-read-address-page?page=${page + 1}`}>{'Next'}</a>
		<a data-other href="/server-read-address-search?q=a">{'Other'}</a>
		<button type="button" data-save onClick={() => fetch('/api/page-rows', { method: 'POST' })}>{'Add'}</button>
	</main>
}
