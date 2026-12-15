import { state } from '@markless/core';

// Loaded only when the card button is pressed.
export default function LazyCard() @{
	let presses = state(0);
	<section data-lazy-card>
		<button type="button" onClick={() => presses++}>{presses}</button>
	</section>
}
