import { state } from '@markless/core';

export default function RorOpened() @{
	let rows = state<{ id: number }[]>([]);

	<main>
		<button type="button" data-add onClick={() => (rows = [{ id: rows.length + 1 }, ...rows])}>add</button>
		@if (rows.length) {
			<ul>
				@for (const row of rows; key row.id) {
					<li data-row={row.id} data-at={String(rows.indexOf(row))} data-front={rows.indexOf(row) === 0 ? 'yes' : 'no'}>{row.id}</li>
				}
			</ul>
		}
	</main>
}
