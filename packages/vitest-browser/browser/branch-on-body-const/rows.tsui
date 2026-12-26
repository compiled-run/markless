import { state } from '@markless/core';

export default function People() @{
	let people = state([
		{ id: 1, name: 'Ann', open: false },
		{ id: 2, name: 'Bo', open: true },
	]);
	let chosen = state(1);
	let all = state(true);
	<main>
		<button type="button" data-flip onClick={() => { people = people.map((person) => ({ ...person, open: !person.open })); }}>Flip</button>
		<button type="button" data-choose onClick={() => { chosen = chosen === 1 ? 2 : 1; }}>Choose</button>
		<button type="button" data-all onClick={() => { all = !all; }}>All</button>
		<button type="button" data-add onClick={() => { people = [...people, { id: 3, name: 'Cy', open: true }]; }}>Add</button>
		<ul>
			@for (const person of people; key person.id) {
				const opened = person.open;
				const picked = person.id === chosen;
				const shown = all;
				const both = opened && picked;
				<li>
					{person.name}
					@if (opened) { <b>open</b> }
					@if (!opened) { <b>shut</b> } @else { <b>not shut</b> }
					@if (both) { <b>both</b> } @else if (picked) { <b>picked</b> } @else { <b>neither</b> }
					@if (shown) { <b>all</b> }
					@switch (opened) { @case true: { <b>case open</b> } @default: { <b>case shut</b> } }
				</li>
			}
		</ul>
	</main>
}
