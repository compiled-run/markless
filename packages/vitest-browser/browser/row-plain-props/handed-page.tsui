import { computed, state } from '@markless/core';

const make = () => 'made';

function Name({ n }: { readonly n: unknown }) @{ <i>{n}</i> }

type Item = { readonly id: string };
type Handed = {
	readonly items: readonly Item[];
	readonly live: number;
	readonly fixed: string;
	readonly made: string;
	readonly deep: string;
};

function Rows({ items, live, fixed, made, deep }: Handed) @{
	const loud = computed(() => deep + '?');
	<ul>
		@for (const it of items; key it.id) {
			<li>
				<Name n={live} /><Name n={fixed} /><Name n={made} /><Name n={made + it.id} /><Name n={loud} />
				@if (it.id !== 'x') { <s>{fixed + it.id}</s> }
			</li>
		}
	</ul>
}

export default function HandedPage() @{
	let items = state([{ id: 'a' }]);
	let hits = state(0);
	<main>
		<button data-add onClick={() => { items = [...items, { id: 'b' }]; }}>add</button>
		<button data-hit onClick={() => { hits++; }}>hit</button>
		<Rows items={items} live={hits} fixed="F" made={make()} deep="D" />
	</main>
}
