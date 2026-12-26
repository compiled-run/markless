import { computed } from '@markless/core';
import { navigate, type PageProps } from '@markless/router';
import { listPage } from '../server/pages.ts';

export default function AddressSearch(props: PageProps) @{
	const rows = computed(async () => listPage(1, props.url.search.slice('?q='.length)));

	<main>
		@try {
			<ul data-rows>
				@for (const row of rows; key row) {
					<li>{row}</li>
				}
			</ul>
		} @pending {
			<p>Loading</p>
		}
		<button type="button" data-filter onClick={() => navigate('/server-read-address-search?q=e')}>{'Only e'}</button>
	</main>
}
