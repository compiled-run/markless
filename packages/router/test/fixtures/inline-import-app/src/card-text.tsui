import { state } from '@markless/core';

export function cardText(): string {
	return 'card ready';
}

export default function LazyCard() @{
	let presses = state(0);
	<section data-lazy-card>
		<button type="button" onClick={() => presses++}>{presses}</button>
	</section>
}
