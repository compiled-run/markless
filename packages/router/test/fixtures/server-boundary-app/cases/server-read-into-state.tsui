import { computed, state } from '@markless/core';
import { keyLength } from '../server/key-size.ts';

export default function KeySizeInState() @{
	const loaded = computed(() => keyLength());
	let size = state(loaded);

	<main>
		<p data-size>{size}</p>
		<button type="button" onClick={() => size++}>Grow</button>
	</main>
}
