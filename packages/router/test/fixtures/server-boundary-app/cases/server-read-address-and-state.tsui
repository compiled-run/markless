import { computed, state } from '@markless/core';
import type { PageProps } from '@markless/router';
import { listPage } from '../server/pages.ts';

export default function AddressAndState({ url }: PageProps) @{
	let size = state(1);
	const rows = computed(async () => listPage(Number(url.searchParams.get('page') ?? '1'), String(size)));

	<main>
		@try {
			<p data-rows>{rows.length}</p>
		} @pending {
			<p>Loading</p>
		}
		<button type="button" onClick={() => size++}>{'More'}</button>
	</main>
}
