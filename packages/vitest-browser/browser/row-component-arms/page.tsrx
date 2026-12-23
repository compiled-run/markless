import { computed, state } from '@markless/core';
import Rows, { type Item } from './rows.tsrx';

function itemsAt(version: number, warned: boolean): Item[] {
	return Array.from({ length: version > 0 ? 4 : 3 }, (_, index) => {
		const id = index + 1;
		return {
			key: `job-${id}`,
			title: id === 2 ? `job ${id} v${version}` : `job ${id}`,
			form: { path: `/jobs/${id}`, fields: id === 2 ? { id: String(id), step: `step-${version}` } : { id: String(id) } },
			consequence: id === 3 || (id === 1 && warned) ? `Job ${id} cannot be undone.` : null,
		};
	});
}

export default function RowComponentArmsPage() @{
	let version = state(0);
	let warned = state(false);
	const loaded = computed(async () => {
		const items = itemsAt(version, warned);
		await Promise.resolve();
		return { items };
	});

	<main>
		<button type="button" data-rename onClick={() => version++}>Rename</button>
		<button type="button" data-warn onClick={() => (warned = !warned)}>Warn</button>
		@try {
			<Rows items={loaded.items} />
		} @pending {
			<p data-pending>Loading</p>
		} @catch (error) {
			<p data-error>{String(error)}</p>
		}
	</main>
}
