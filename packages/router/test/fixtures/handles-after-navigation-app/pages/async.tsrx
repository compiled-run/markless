import { computed } from '@markless/core';
import { navigate, type PageProps } from '@markless/router';
import Rows, { listRows } from '../lib/rows.tsrx';

async function loadItems(signal: AbortSignal) {
	await new Promise((resolve) => setTimeout(resolve, 150));
	signal.throwIfAborted();
	return ['a', 'b', 'c'].map((key) => ({ key, href: `/async?open=${key}` }));
}

export default function AsyncRows({ url }: PageProps) @{
	const list = listRows();
	const openKey = computed(() => url.searchParams.get('open') ?? '');
	const items = computed(async ({ signal }) => loadItems(signal));

	async function close() {
		const key = openKey;
		await navigate('/async', { scroll: false });
		(globalThis as { __rowsAfter?: number }).__rowsAfter = list.rows.length;
		list.rows.find((row) => row.dataset.key === key)?.focus();
	}

	<main>
		@try {
			<Rows items={items} />
		} @pending {
			<p data-loading>loading</p>
		}
		<p data-open>{openKey}</p>
		<button type="button" data-close hidden={openKey === ''} onClick={close}>close</button>
	</main>
}
