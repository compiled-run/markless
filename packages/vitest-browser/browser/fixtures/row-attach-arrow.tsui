import { state } from '@markless/core';
import { firstRows, mark, withAdded, withoutFirst } from './row-attach-log.ts';

// An inline arrow that reads no row, started when the row is visible.
export function App() @{
	let rows = state(firstRows());

	<main>
		<button data-op="add" onClick={() => rows = withAdded(rows)}>Add</button>
		<button data-op="drop" onClick={() => rows = withoutFirst(rows)}>Drop</button>
		<ul>
			@for (const row of rows; key row.id) {
				<li onVisible={() => {}} attach={(host) => mark(host)}>{row.text}</li>
			}
		</ul>
	</main>
}
