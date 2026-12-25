import { computed } from '@markless/core';
import type { PageProps } from '@markless/router';
import { listPage } from '../server/pages.ts';
import { PlainSaveButton } from '../components/plain-save-button.tsrx';

export default function AddressChildSaves({ url }: PageProps) @{
	const page = computed(() => Number(url.searchParams.get('page') ?? '1'));
	const rows = computed(async () => listPage(page));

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
		<PlainSaveButton />
	</main>
}
