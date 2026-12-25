import { state } from '@markless/core';
import { Handing, Picking, Renaming, Shouting } from './parts.tsrx';

export default function Page() @{
	let person = state({ name: 'Ann' });
	let rows = state([{ id: 1, name: 'Row' }]);
	<main>
		<button
			type="button"
			data-rename
			onClick={() => {
				person.name += '!';
				rows[0].name += '!';
			}}
		>
			rename
		</button>
		<div data-place="handed"><Handing label={person.name} /></div>
		<div data-place="renamed on the way"><Renaming title={person.name} /></div>
		<div data-place="read from a record"><Picking person={person} /></div>
		<div data-place="worked out"><Shouting label={person.name} /></div>
		<div data-place="constant"><Handing label="Fixed" /></div>
		<div data-place="in a row">
			@for (const row of rows; key row.id) {
				<Handing label={row.name} />
			}
		</div>
	</main>
}
