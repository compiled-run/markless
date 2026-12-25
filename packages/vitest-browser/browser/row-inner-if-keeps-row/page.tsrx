import { state } from '@markless/core';
import { Imported } from './parts.tsrx';

function Counter({ start = 0 }) @{
	let count = state(0);
	<button type="button" data-count onClick={() => count++}>{count + start}</button>
}

function Details({ person }) @{
	<div>@if (person.open) { <em>open {person.name}</em> } @else { <b>shut</b> }</div>
}

function Deep({ person }) @{
	<div>@if (person.vip) { <p>vip @if (person.open) { <em>open</em> } @else { <b>shut</b> }</p> }</div>
}

function Straight({ person }) @{
	<div>@if (person.vip) { <>@if (person.open) { <em>open</em> } @else { <b>shut</b> }<p>vip</p></> }</div>
}

function Named({ name }) @{ <i>{name}</i> }

function WithPart({ person }) @{
	<div>@if (person.open) { <Named name={person.name} /> } @else { <b>shut</b> }</div>
}

function Pressable({ person, onSay }) @{
	<div>@if (person.open) { <button type="button" data-say onClick={() => onSay(person.name)}>open {person.name}</button> } @else { <b>shut</b> }</div>
}

function Panel({ person }) @{
	<section><input /><Counter />@if (person.open) { <em>open {person.name}</em> } @else { <b>shut</b> }</section>
}

function Card({ person }) @{
	let count = state(0);
	<section><input /><button type="button" data-count onClick={() => count++}>{count}</button>@if (person.open) { <em>open {person.name}</em> } @else { <b>shut</b> }</section>
}

export default function Page() @{
	let people = state([{ id: 'a', open: false, vip: true, name: 'Ann' }, { id: 'b', open: true, vip: true, name: 'Bo' }]);
	let shown = state(true);
	let said = state('');
	<main>
		<button type="button" data-flip onClick={() => (people = people.map((p) => ({ ...p, open: !p.open })))}>flip</button>
		<button type="button" data-rename onClick={() => (people = people.map((p) => ({ ...p, name: p.name + '!' })))}>rename</button>
		<button type="button" data-both onClick={() => (people = people.map((p) => ({ ...p, open: !p.open, name: p.name + '?' })))}>both</button>
		<button type="button" data-twice onClick={() => { people = people.map((p) => ({ ...p, open: !p.open })); people = people.map((p) => ({ ...p, open: !p.open, name: p.name + '~' })); }}>twice</button>
		<button type="button" data-reverse onClick={() => (people = people.toReversed())}>reverse</button>
		<button type="button" data-shown onClick={() => (shown = !shown)}>shown</button>
		<output>{said}</output>
		<ul data-list="after">@for (const p of people; key p.id) { <li><input /><Counter /><Details person={p} /></li> }</ul>
		<ul data-list="before">@for (const p of people; key p.id) { <li><Details person={p} /><input /><Counter /></li> }</ul>
		<ul data-list="imported">@for (const p of people; key p.id) { <li><input /><Counter /><Imported person={p} /></li> }</ul>
		<ul data-list="two of them">@for (const p of people; key p.id) { <li><input /><Details person={p} /><Counter /><Details person={p} /></li> }</ul>
		<ul data-list="a component in it">@for (const p of people; key p.id) { <li><input /><Counter /><WithPart person={p} /></li> }</ul>
		<ul data-list="inside another">@for (const p of people; key p.id) { <li><input /><Counter /><Deep person={p} /></li> }</ul>
		<ul data-list="straight inside another">@for (const p of people; key p.id) { <li><input /><Counter /><Straight person={p} /></li> }</ul>
		<ul data-list="in the row's own">@for (const p of people; key p.id) { <li><input /><Counter />@if (shown) { <p>@if (p.open) { <em>open {p.name}</em> } @else { <b>shut</b> }</p> }</li> }</ul>
		<ul data-list="a prop beside">@for (const p of people; key p.id) { <li><input /><Counter start={p.open ? 10 : 0} /><Details person={p} /></li> }</ul>
		<ul data-list="alone">@for (const p of people; key p.id) { <li><input /><Details person={p} /></li> }</ul>
		<ul data-list="inside the only component">@for (const p of people; key p.id) { <li><Panel person={p} /></li> }</ul>
		<ul data-list="the row is the component">@for (const p of people; key p.id) { <Panel person={p} /> }</ul>
		<ul data-list="the component's own state">@for (const p of people; key p.id) { <li><Card person={p} /></li> }</ul>
		<ul data-list="handler">@for (const p of people; key p.id) { <li><Counter /><Pressable person={p} onSay={(name) => (said += name)} /></li> }</ul>
	</main>
}
