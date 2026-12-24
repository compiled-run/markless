import { state } from '@markless/core';

function Icon({ name }: { readonly name: unknown }) @{
	<i>{name}</i>
}

export default function OuterReadsPage() @{
	let groups = state([{ id: 'a', t: 'A', subs: [{ id: 'x', n: 1 }] }]);
	let picked = state(0);
	<div>
		<button data-more onClick={() => { groups = [...groups, { id: 'b', t: 'B', subs: [{ id: 'x', n: 1 }] }]; }}>more</button>
		<button data-sub onClick={() => { groups[0].subs = [...groups[0].subs, { id: 'y', n: 1 }]; }}>sub</button>
		<button data-name onClick={() => { groups[0].t = 'Z'; }}>name</button>
		<button data-pick onClick={() => { picked = 1; }}>pick</button>
		<ul data-list="two parts">
			@for (const group of groups; key group.id) {
				<li><ol>@for (const sub of group.subs; key sub.id) { <li data-row><Icon name={group.t} /><Icon name={sub.id} /></li> }</ol></li>
			}
		</ul>
		<ul data-list="one part">
			@for (const group of groups; key group.id) {
				<li><ol>@for (const sub of group.subs; key sub.id) { <li data-row><Icon name={group.t} />{sub.id}</li> }</ol></li>
			}
		</ul>
		<ul data-list="own text">
			@for (const group of groups; index g; key group.id) {
				<li><ol>@for (const sub of group.subs; key sub.id) { <li data-row><b>{group.t + g}</b><Icon name={sub.id} /><Icon name="." /></li> }</ol></li>
			}
		</ul>
		<ul data-list="picked arm">
			@for (const group of groups; key group.id) {
				<li><ol>@for (const sub of group.subs; key sub.id) { <li data-row>@if (sub.n === picked) { <Icon name={group.t} /> } @else { <b>?</b> }</li> }</ol></li>
			}
		</ul>
	</div>
}
