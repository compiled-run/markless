import { state } from '@markless/core';

export default function Tally() @{
	let presses = state(0);

	<section data-tally>
		<p>{'A part with its own state that every list page renders alike, so a navigation between two of them keeps it.'}</p>
		<p>{'It sits beside the list, which a new query changes, and its count is its own, which a new query does not touch.'}</p>
		<p>{'It is long enough to be worth keeping: a kept part saves its own markup, and a part this small would not be.'}</p>
		<p>{'The count it shows and the button that raises it are its own state and handler, and both survive the swap.'}</p>
		<button type="button" data-press onClick={() => presses++}>{`pressed ${presses}`}</button>
	</section>
}
