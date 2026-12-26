import { state } from '@markless/core';
import { keyLength } from '../server/key-size.ts';

export default function KeySizeWithCounter() @{
	const size = keyLength();
	let presses = state(0);

	<main>
		<p data-size>{size}</p>
		<p data-presses>{presses}</p>
		<button type="button" onClick={() => presses++}>Press</button>
	</main>
}
