import { computed, state } from '@markless/core';
import { keyLength } from '../server/key-size.ts';

function sizeText(): string {
	return `size ${keyLength()}`;
}

export default function KeySizeSharedHelper() @{
	const loaded = computed(() => sizeText());
	let shown = state(loaded);
	let label = state('');

	<main>
		<p data-size>{shown}</p>
		<p data-label>{label}</p>
		<button type="button" onClick={() => (label = sizeText())}>Show</button>
	</main>
}
