import { state } from '@markless/core';

function Icon({ name }: { readonly name: unknown }) @{
	<i>{name}</i>
}

function Count() @{
	let count = state(0);
	<button data-count onClick={() => { count++; }}>{count}</button>
}

function Counted({ id, at, place }: { readonly id: string; readonly at: number; readonly place: number }) @{
	let count = state(0);
	<li>{id}<button data-own-count onClick={() => { count++; }}>{count}</button><b>{at}</b><u>{place}</u></li>
}

export default function IndexPage() @{
	let items = state([{ id: 'a' }, { id: 'b' }]);
	let marked = state(false);
	<div>
		<button data-mark onClick={() => { marked = true; }}>mark</button>
		<button data-flip onClick={() => { items = [...items].reverse(); }}>flip</button>
		<button data-more onClick={() => { items = [...items, { id: 'c' }]; }}>more</button>
		<ul data-list="own text">
			@for (const item of items; index i; key item.id) {
				<li><Icon name={item.id} /><Icon name="-" /><b>{i}</b></li>
			}
		</ul>
		<ul data-list="text beside a part">
			@for (const item of items; index i; key item.id) {
				<li>{i}.<Icon name={item.id} /><Icon name="-" /></li>
			}
		</ul>
		<ul data-list="a part">
			@for (const item of items; index i; key item.id) {
				<li><Icon name={item.id} /><Icon name={i} /></li>
			}
		</ul>
		<ul data-list="an arm page state picks">
			@for (const item of items; index i; key item.id) {
				<li><u>{item.id}</u>@if (marked) { <Icon name={i} /> } @else { <b>?</b> }</li>
			}
		</ul>
		<ul data-list="an arm the index picks">
			@for (const item of items; index i; key item.id) {
				<li><u>{item.id}</u>@if (i === 0) { <Icon name="first" /> } @else { <b>{i}</b> }</li>
			}
		</ul>
		<ul data-list="projected text">
			@for (const item of items; index i; key item.id) {
				<li><Frame><u>{item.id}</u>{i}</Frame></li>
			}
		</ul>
		<ul data-list="beside state">
			@for (const item of items; index i; key item.id) {
				<li><u>{item.id}</u><Count /><Icon name="-" /><b>{i}</b></li>
			}
		</ul>
		<ul data-list="a part that is the row">
			@for (const item of items; index i; key item.id) {
				<Counted id={item.id} at={i} place={i + 1} />
			}
		</ul>
	</div>
}

function Frame({ children }: { readonly children: unknown }) @{
	<em>{children}</em>
}
