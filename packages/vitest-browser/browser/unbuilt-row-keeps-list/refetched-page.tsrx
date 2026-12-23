import { computed, state } from '@markless/core';
import { deleteEntry, listEntries, saveEntry } from './store.ts';

function Badge({ label }) @{
	<b class="badge">{label}</b>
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
					<li data-row={entry.id}><Badge label={entry.id} /><p>@for (const tag of entry.tags; key tag) { <i>{tag}</i> } @empty { <i>no tags</i> }</p><button data-delete onClick={async () => {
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
