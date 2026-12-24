import { state } from '@markless/core';
import { Info } from './info.tsrx';
import { Swatch } from './swatch.tsrx';

export function Page() @{
	let open = state(false);
	<main>
		<Swatch />
		<button type="button" data-toggle="" onClick={() => (open = !open)}>toggle</button>
		@if (open) { <Info /> }
	</main>
}
