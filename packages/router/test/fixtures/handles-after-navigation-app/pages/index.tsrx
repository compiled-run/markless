import { computed } from '@markless/core';
import { navigate, type PageProps } from '@markless/router';
import Rows, { listRows } from '../lib/rows.tsrx';

const ITEMS = ['a', 'b', 'c'].map((key) => ({ key, href: `/?open=${key}` }));

export default function Home({ url }: PageProps) @{
	const list = listRows();
	const openKey = computed(() => url.searchParams.get('open') ?? '');

	async function close() {
		const key = openKey;
		await navigate('/', { scroll: false });
		(globalThis as { __rowsAfter?: number }).__rowsAfter = list.rows.length;
		list.rows.find((row) => row.dataset.key === key)?.focus();
	}

	<main>
		<Rows items={ITEMS} />
		<p data-open>{openKey}</p>
		<button type="button" data-close hidden={openKey === ''} onClick={close}>close</button>
	</main>
}
