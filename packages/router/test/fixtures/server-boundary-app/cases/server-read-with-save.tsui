import { computed, state } from '@markless/core';
import { listRows } from '../server/rows.ts';

export default function RowsWithSave() @{
	const rows = computed(async () => listRows());
	let status = state('idle');

	<main>
		@try {
			<>
				<ul data-rows>
					@for (const row of rows; key row) {
						<li>{row}</li>
					}
				</ul>
				<p data-count>{rows.length}</p>
			</>
		} @pending {
			<p>Loading</p>
		}
		<button type="button" data-save onClick={async () => {
			await fetch('/api/rows', { method: 'POST' });
			status = 'saved';
		}}>{'Add'}</button>
		<span data-status>{status}</span>
	</main>
}
