import { state } from '@markless/core';

export default function Counter({ label }: { readonly label: string }) @{
	let hits = state(0);
	<em data-counter={label} onClick={() => hits++}>{label}-{hits}</em>
}
