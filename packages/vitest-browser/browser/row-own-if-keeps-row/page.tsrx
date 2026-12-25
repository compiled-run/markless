import { state } from '@markless/core';
import { Badge, Counter, People } from './parts.tsrx';

export default function Page() @{
	let people = state([{ id: 'a', open: false, name: 'Ann' }, { id: 'b', open: true, name: 'Bo' }]);
	let all = state(true);
	let pressed = state('');
	<main>
		<button type="button" data-flip onClick={() => (people = people.map((p) => (p.id === 'a' ? { ...p, open: !p.open } : p)))}>flip</button>
		<button type="button" data-flip-in-place onClick={() => (people[0].open = !people[0].open)}>flip in place</button>
		<button type="button" data-rename onClick={() => (people = people.map((p) => ({ ...p, name: p.name + '!' })))}>rename</button>
		<button type="button" data-flip-and-rename onClick={() => (people = people.map((p) => ({ ...p, open: !p.open, name: p.name + '?' })))}>both</button>
		<button type="button" data-reverse onClick={() => (people = people.toReversed())}>reverse</button>
		<button type="button" data-add onClick={() => (people = [...people, { id: 'c', open: false, name: 'Cy' }])}>add</button>
		<button type="button" data-flip-c onClick={() => (people = people.map((p) => (p.id === 'c' ? { ...p, open: !p.open } : p)))}>flip c</button>
		<button type="button" data-all onClick={() => (all = !all)}>all</button>
		<button type="button" data-trade onClick={() => { all = !all; people = people.map((p) => ({ ...p, open: !p.open, name: p.name + '~' })); }}>trade</button>
		<button type="button" data-undone onClick={() => { const was = people; people = people.map((p) => ({ ...p, open: !p.open, name: 'gone' })); people = was; pressed += '.'; }}>undone</button>
		<output data-pressed>{pressed}</output>
		<ul data-list="markup">@for (const person of people; key person.id) { <li><input /><Counter />@if (person.open) { <em>open {person.name}</em> } @else { <b>shut</b> }</li> }</ul>
		<ul data-list="component">@for (const person of people; key person.id) { <li><input /><Counter />@if (person.open) { <Badge tone={person.name} /> } @else { <b>shut</b> }</li> }</ul>
		<ul data-list="switch">@for (const person of people; key person.id) { <li><input /><Counter />@switch (person.open) { @case true: { <em>open {person.name}</em> } @default: { <b>shut</b> } }</li> }</ul>
		<ul data-list="beside text">@for (const person of people; key person.id) { <li><input /><Counter /><p>@if (person.open) { <em>open</em> } @else { <b>shut</b> }</p><span>{person.name}</span></li> }</ul>
		<ul data-list="handler">@for (const person of people; key person.id) { <li><input /><Counter />@if (person.open) { <button type="button" data-say onClick={() => (pressed += person.name)}>open {person.name}</button> } @else { <b>shut</b> }</li> }</ul>
		<ul data-list="page state too">@for (const person of people; key person.id) { <li><input /><Counter />@if (person.open === all) { <em>same {person.name}</em> } @else { <b>other {person.name}</b> }</li> }</ul>
		<People people={people} />
	</main>
}
