import { shared, state } from '@markless/core';
import { firstRows, record, withAdded, withoutFirst } from './row-attach-log.ts';

export const timeline = shared(() => {
	const data = state({ rows: firstRows() });

	return {
		...data,
		add() {
			data.rows = withAdded(data.rows);
		},
		drop() {
			data.rows = withoutFirst(data.rows);
		},
	};
});

// Rows from a shared() store, as agent-chat's timeline is.
export function App() @{
	const store = timeline();

	<main>
		<button data-op="add" onClick={() => store.add()}>Add</button>
		<button data-op="drop" onClick={() => store.drop()}>Drop</button>
		<ul>
			@for (const row of store.rows; key row.id) {
				<li onIdle={() => {}} attach={record('shared')}>{row.text}</li>
			}
		</ul>
	</main>
}
