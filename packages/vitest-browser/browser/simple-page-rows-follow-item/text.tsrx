import { state } from '@markless/core';

function rename(person: { name: string }) { person.name += '?'; }

// Nothing here but a list and its buttons, so a client-only build draws the page with its smallest renderer.
export default function Text() @{
	let people = state([
		{ id: 1, name: 'Ann', at: { city: 'Oslo' } },
		{ id: 2, name: 'Bo', at: { city: 'Bonn' } },
	]);
	<main>
		<button type="button" data-one onClick={() => { people[1].name = 'Bea'; }}>One</button>
		<button type="button" data-deep onClick={() => { people[1].at.city = 'Rome'; }}>Deep</button>
		<button type="button" data-every onClick={() => { for (const person of people) person.name += '!'; }}>Every</button>
		<button type="button" data-helper onClick={() => { rename(people[0]); }}>Helper</button>
		<button type="button" data-copy onClick={() => { people[0].name = 'Al'; people = [...people]; }}>Copy</button>
		<button type="button" data-push onClick={() => { people[0].name = 'Abe'; people.push({ id: 3, name: 'Cy', at: { city: 'Cork' } }); }}>Push</button>
		<ul>@for (const person of people; key person.id) { <li><button type="button" data-own onClick={() => { person.name = 'own'; }}>{person.name}</button> <i>{person.at.city}</i></li> }</ul>
	</main>
}
