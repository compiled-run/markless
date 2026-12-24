import { state } from '@markless/core';
import { BadgePanel, BarePanel, HandingPanel, Panel } from './panel.tsrx';
import { Plate } from './plate.tsrx';

export default function Page() @{
	let people = state([{ id: 'a', open: false, name: 'Ann' }, { id: 'b', open: true, name: 'Bo' }]);
	<main>
		<button type="button" data-flip onClick={() => (people = people.map((p) => (p.id === 'a' ? { ...p, open: !p.open } : p)))}>flip</button>
		<button type="button" data-rename onClick={() => (people = people.map((p) => ({ ...p, name: p.name + '!' })))}>rename</button>
		<button type="button" data-reverse onClick={() => (people = people.toReversed())}>reverse</button>
		<button type="button" data-add onClick={() => (people = [...people, { id: 'c', open: false, name: 'Cy' }])}>add</button>
		<button type="button" data-flip-c onClick={() => (people = people.map((p) => (p.id === 'c' ? { ...p, open: !p.open } : p)))}>flip c</button>
		<ul data-list="expression">@for (const person of people; key person.id) { <li><Panel open={!!person.open} label={person.name} /></li> }</ul>
		<div data-list="own row">@for (const person of people; key person.id) { <Panel open={!!person.open} label={person.name} /> }</div>
		<ul data-list="component arm">@for (const person of people; key person.id) { <li><BadgePanel open={!!person.open} label={person.name} /></li> }</ul>
		<ul data-list="plain">@for (const person of people; key person.id) { <li><Panel open={person.open} label={person.name} /></li> }</ul>
		<ul data-list="handed on">@for (const person of people; key person.id) { <li><HandingPanel open={person.open} label={person.name} /></li> }</ul>
		<ul data-list="fragment">@for (const person of people; key person.id) { <li><BarePanel open={person.open} label={person.name} /></li> }</ul>
		<div data-list="fragment as own row">@for (const person of people; key person.id) { <BarePanel open={person.open} label={person.name} /> }</div>
		<ul data-list="stateless">@for (const person of people; key person.id) { <li><Plate open={person.open} label={person.name} /></li> }</ul>
	</main>
}
