import { state } from '@markless/core';

function Frame({ children }) @{ <div>{children}</div> }

function Kept({ children }) @{
	let presses = state(0);
	<div onClick={() => presses++}>{children}<i>{presses}</i></div>
}

function Badge({ name }) @{
	let presses = state(0);
	<em data-badge onClick={() => presses++}>{name} {presses}</em>
}

export default function Page() @{
	let people = state([{ id: 1, name: 'Ann', open: false, role: 'cook' }, { id: 2, name: 'Bo', open: true, role: 'host' }]);
	<main>
		<button type="button" data-flip onClick={() => { people = people.map((p) => ({ ...p, open: !p.open })); }}>flip</button>
		<button type="button" data-rename onClick={() => { people = people.map((p) => ({ ...p, name: p.name + '!' })); }}>rename</button>
		<button type="button" data-add onClick={() => { people = [...people, { id: 3, name: 'Cy', open: true, role: 'cook' }]; }}>add</button>
		<ul data-shape="markup">@for (const p of people; key p.id) { <li><Frame>@if (p.open) { <em>{p.name}</em> } @else { <b>shut</b> }</Frame></li> }</ul>
		<ul data-shape="the row itself">@for (const p of people; key p.id) { <Frame>@if (p.open) { <em>{p.name}</em> } @else { <b>shut</b> }</Frame> }</ul>
		<ul data-shape="deeper in the children">@for (const p of people; key p.id) { <li><Frame><q>@if (p.open) { <em>{p.name}</em> } @else { <b>shut</b> }</q></Frame></li> }</ul>
		<ul data-shape="two components deep">@for (const p of people; key p.id) { <li><Frame><Frame>@if (p.open) { <em>{p.name}</em> } @else { <b>shut</b> }</Frame></Frame></li> }</ul>
		<ul data-shape="switch">@for (const p of people; key p.id) { <li><Frame>@switch (p.role) { @case 'cook': { <em>cooks</em> } @default: { <b>hosts</b> } }</Frame></li> }</ul>
		<ul data-shape="component">@for (const p of people; key p.id) { <li><Frame>@if (p.open) { <Badge name={p.name} /> } @else { <b>shut</b> }</Frame></li> }</ul>
		<ul data-shape="component with state">@for (const p of people; key p.id) { <li><Kept>@if (p.open) { <em>{p.name}</em> } @else { <b>shut</b> }</Kept></li> }</ul>
	</main>
}
