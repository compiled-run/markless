import { state } from '@markless/core';

export type Person = { readonly id: string; readonly open: boolean; readonly name: string };

export function Counter() @{
	let count = state(0);
	<button type="button" data-count onClick={() => count++}>{count}</button>
}

export function Badge({ tone }: { readonly tone: string }) @{
	let presses = state(0);
	<i data-badge onClick={() => presses++}>{tone} {presses}</i>
}

export function People({ people }: { readonly people: ReadonlyArray<Person> }) @{
	<ul data-list="handed in">
		@for (const person of people; key person.id) {
			<li><input /><Counter />@if (person.open) { <Badge tone={person.name} /> } @else { <b>shut</b> }</li>
		}
	</ul>
}
