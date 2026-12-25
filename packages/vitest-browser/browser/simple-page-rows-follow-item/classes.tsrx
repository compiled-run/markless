import { state } from '@markless/core';

// Only the classes read page state in the rows, which a client-only build draws with its smallest renderer.
export default function Chosen() @{
	let people = state([
		{ id: 1, name: 'Ann', team: 1 },
		{ id: 2, name: 'Bo', team: 2 },
	]);
	let chosen = state(1);
	<main>
		<button type="button" data-next onClick={() => { chosen++; }}>Next</button>
		<button type="button" data-both onClick={() => { chosen = 1; people = people.map((person) => ({ ...person, name: person.name + '!' })); }}>Both</button>
		<button type="button" data-swap onClick={() => { people = people.map((person) => ({ ...person, team: 3 - person.team })); }}>Swap teams</button>
		<button type="button" data-field onClick={() => { people[1].team = 9; }}>Field</button>
		<button type="button" data-add onClick={() => { people = [...people, { id: 3, name: 'Cy', team: 3 }]; chosen = 3; }}>Add</button>
		<ul data-by="id">@for (const person of people; key person.id) { <li class={person.id === chosen ? 'on' : ''}>{person.name}</li> }</ul>
		<ul data-by="team">@for (const person of people; key person.id) { <li class={person.team === chosen ? 'on' : ''}>{person.name}</li> }</ul>
		<ul data-by="two classes">@for (const person of people; key person.id) { <li class={person.team === chosen ? 'on' : 'off'}>{person.name}</li> }</ul>
	</main>
}
