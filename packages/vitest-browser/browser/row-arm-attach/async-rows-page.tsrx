import { computed, state } from '@markless/core';
import { returnStore } from './return-store.tsrx';
import StoreRowLink from './store-row-link.tsrx';

async function loadRows(): Promise<{ key: string; title: string }[]> {
	await new Promise((resolve) => setTimeout(resolve, 20));
	return [
		{ key: 'a', title: 'Alpha' },
		{ key: 'b', title: 'Beta' },
		{ key: 'c', title: 'Gamma' },
	];
}

export default function AsyncRowsPage() @{
	const store = returnStore();
	const rows = computed(async () => await loadRows());
	let keys = state(0);

	<main onDocumentKeyDown={(event: KeyboardEvent) => {
		if (event.key !== 'ArrowDown') return;
		keys++;
		store.links[0]?.focus();
	}}>
		<button type="button" data-return="b" onClick={() => (store.box.returning = 'b')}>return to b</button>
		<button type="button" data-return="c" onClick={() => (store.box.returning = 'c')}>return to c</button>
		<p data-keys>{`keys ${keys}`}</p>
		@try {
			<ul>
				@for (const row of rows; key row.key) {
					<StoreRowLink row={row} />
				}
			</ul>
		} @pending {
			<p>loading</p>
		}
	</main>
}
