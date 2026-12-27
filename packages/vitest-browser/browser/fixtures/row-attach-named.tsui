import { state } from '@markless/core';
import { firstRows, mark, withAdded, withoutFirst } from './row-attach-log.ts';

function stamp(host) {
	host.dataset.stamped = 'yes';
	return mark(host);
}

// A function from this file, started by a click on the row.
export function App() @{
	let rows = state(firstRows());

	<main>
		<button data-op="add" onClick={() => rows = withAdded(rows)}>Add</button>
		<button data-op="drop" onClick={() => rows = withoutFirst(rows)}>Drop</button>
		<ul>
			@for (const row of rows; key row.id) {
				<li data-row onClick={() => {}} attach={stamp}>{row.text}</li>
			}
		</ul>
	</main>
}
