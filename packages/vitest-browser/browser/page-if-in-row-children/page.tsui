import { state } from '@markless/core';

function Frame({ children }) @{
	let presses = state(0);
	<div><i data-frame onClick={() => presses++}>{presses}</i>{children}</div>
}

function Details({ person, all }) @{ <>@if (all) { <em>{person.name}</em> } @else { <b>shut</b> }</> }
function Chosen({ person, chosen }) @{ <q>@if (person.id === chosen) { <em>{person.name}</em> } @else { <b>shut</b> }</q> }
function Word({ person, word }) @{ <q>@if (person.open) { <em>{word}</em> } @else { <b>shut</b> }</q> }
function Pick({ person, onPick }) @{ <q>@if (person.open) { <button type="button" data-pick onClick={onPick}>pick</button> } @else { <b>shut</b> }</q> }

// The two ways out the build warning names for an @if that page state changes among a row component's children.
export default function Page() @{
	let people = state([{ id: 1, name: 'Ann', open: false }, { id: 2, name: 'Bo', open: false }, { id: 3, name: 'Cy', open: false }]);
	let all = state(false);
	let chosen = state(0);
	let word = state('hi');
	<main>
		<button type="button" data-all onClick={() => { all = !all; }}>all</button>
		<button type="button" data-choose onClick={() => { chosen = chosen === 1 ? 2 : 1; }}>choose</button>
		<button type="button" data-open onClick={() => { people = people.map((p) => ({ ...p, open: !p.open })); }}>open</button>
		<button type="button" data-word onClick={() => { word += '!'; }}>word</button>
		<button type="button" data-add onClick={() => { people = [...people, { id: 4, name: 'Di', open: true }]; }}>add</button>
		<output>{chosen}</output>
		<section data-way="own component">
			<ul data-shape="page state">@for (const p of people; key p.id) { <li><Frame><Details person={p} all={all} /></Frame></li> }</ul>
			<ul data-shape="item and page state">@for (const p of people; key p.id) { <li><Frame><Chosen person={p} chosen={chosen} /></Frame></li> }</ul>
			<ul data-shape="page text">@for (const p of people; key p.id) { <li><Frame><Word person={p} word={word} /></Frame></li> }</ul>
			<ul data-shape="press">@for (const p of people; key p.id) { <li><Frame><Pick person={p} onPick={() => { chosen = p.id; }} /></Frame></li> }</ul>
			<ul data-shape="row is the component">@for (const p of people; key p.id) { <Frame><Chosen person={p} chosen={chosen} /></Frame> }</ul>
		</section>
		<section data-way="around">
			<ul data-shape="page state">@for (const p of people; key p.id) { <li>@if (all) { <Frame><em>{p.name}</em></Frame> } @else { <Frame><b>shut</b></Frame> }</li> }</ul>
			<ul data-shape="item and page state">@for (const p of people; key p.id) { <li>@if (p.id === chosen) { <Frame><em>{p.name}</em></Frame> } @else { <Frame><b>shut</b></Frame> }</li> }</ul>
		</section>
	</main>
}
