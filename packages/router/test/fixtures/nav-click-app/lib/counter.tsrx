import { state } from '@markless/core';

export default function Counter() @{
	let presses = state(0);

	<section data-counter>
		<p>{'Every page renders this counter, and a navigation keeps the count the reader reached.'}</p>
		<p>{'A part this small would not be worth keeping, so these notes make it long enough to keep.'}</p>
		<p>{'The count it shows is its own state, and the button that raises it is its own handler.'}</p>
		<button type="button" data-press onClick={() => presses++}>{`pressed ${presses}`}</button>
	</section>
}
