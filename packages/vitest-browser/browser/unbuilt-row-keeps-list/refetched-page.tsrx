import { computed, state } from '@markless/core';
import { deleteEntry, listEntries, saveEntry } from './store.ts';

function Badge({ label }) @{
	<b class="badge">{label}</b>
}

function Mark({ label }) @{
	<i class="mark">{label}</i>
}

export function App() @{
	let version = state(0);
	const entries = computed(async () => {
		const asked = version;
		return listEntries();
	});

	<main>
		<button data-add onClick={async () => {
			await saveEntry('three');
			version = version + 1;
		}}>Add</button>
		@try {
			<ul>
				@for (const entry of entries; key entry.id) {
					<li data-row={entry.id}><Badge label={entry.id} /><Mark label={entry.id} /><button data-delete onClick={async () => {
						await deleteEntry(entry.id);
						version = version + 1;
					}}>x</button></li>
				}
			</ul>
		} @pending {
			<p data-loading>Loading</p>
		}
	</main>
}
