import { computed, state } from '@markless/core';
import { CalledSave, HandedSave, OwnSave } from '../../src/saves-from/buttons.tsrx';
import { addVisit, addVisitSoon, loadVisits } from '../../src/saves-from/visits.ts';

function saveHere() {
	void fetch('/api/visits?room=own', { method: 'POST' });
}

export default function Own() @{
	const alias = addVisit;
	const visits = computed(async () => await loadVisits('own'));
	let rows = state([{ id: 'a' }, { id: 'b' }]);
	let typed = state('');

	<main>
		@try {
			<p data-visits>{visits}</p>
		} @pending {
			<p>Loading</p>
		}
		<button type="button" data-press="arrow" onClick={() => addVisit()}>Arrow</button>
		<button type="button" data-press="direct" onClick={addVisit}>Direct</button>
		<button type="button" data-press="block" onClick={() => { addVisit(); }}>Block</button>
		<button type="button" data-press="void" onClick={() => void addVisit()}>Void</button>
		<button type="button" data-press="module" onClick={() => saveHere()}>Module</button>
		<button type="button" data-press="inline" onClick={() => { fetch('/api/visits?room=own', { method: 'POST' }); }}>Inline</button>
		<button type="button" data-press="awaited" onClick={async () => { await addVisit(); }}>Awaited</button>
		<button type="button" data-press="soon" onClick={() => addVisitSoon()}>Soon</button>
		<button type="button" data-press="writes" onClick={() => { typed = 'sent'; addVisit(); }}>{typed || 'Writes'}</button>
		<button type="button" data-press="alias" onClick={() => alias()}>Alias</button>
		<OwnSave />
		<HandedSave onSave={() => addVisit()} />
		<CalledSave onSave={() => addVisit()} />
		<form data-form onSubmit={(event) => { event.preventDefault(); addVisit(); }}>
			<button type="submit" data-press="submit">Submit</button>
		</form>
		<form method="post" action="/api/visits?room=own&form">
			<button type="submit" data-press="in-place">In place</button>
		</form>
		<input type="checkbox" aria-label="Change" data-press="change" onChange={() => addVisit()} />
		<input aria-label="Key" data-key onKeyDown={(event) => { if (event.key === 'Enter') addVisit(); }} />
		<ul>
			@for (const row of rows; key row.id) {
				<li><button type="button" data-press={`row-${row.id}`} onClick={() => addVisit()}>Row</button></li>
			}
		</ul>
	</main>
}
