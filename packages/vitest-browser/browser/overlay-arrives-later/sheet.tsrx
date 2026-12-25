import { state } from '@markless/core';

export function Sheet({ name }: { readonly name: string }) @{
	let open = state(false);
	let dismissed = state(0);
	<section data-sheet={name}>
		<button data-open onClick={() => (open = true)}>open</button>
		<output>{dismissed}</output>
		<div overlay hidden={!open} aria-modal="true" role="dialog" onDismiss={() => { dismissed += 1; open = false; }}>sheet</div>
	</section>
}
