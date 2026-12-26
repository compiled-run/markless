import { state } from '@markless/core';

export default function Counter() @{
	let presses = state(0);

	<section class="counter" data-counter>
		<p class="note">{'This counter sits under the page content, so the page before it moves its place in the document.'}</p>
		<p class="note">{'Every page renders it, and a navigation in place keeps the count the reader reached.'}</p>
		<p class="note">{'A part this small would not be worth keeping, so these notes make it long enough: a kept part saves its own markup.'}</p>
		<p class="note">{'The count it shows is its own state, and the button that raises it is its own handler, both of which survive the swap.'}</p>
		<button type="button" data-press onClick={() => presses++}>{`pressed ${presses}`}</button>
	</section>
}
