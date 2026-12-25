import { state } from '@markless/core';

export function Panel({ name }: { readonly name: string }) @{
	let opened = state(0);
	<section data-panel>
		<b>{name}</b>
		<button data-open onClick={() => opened++}>{opened}</button>
	</section>
}
