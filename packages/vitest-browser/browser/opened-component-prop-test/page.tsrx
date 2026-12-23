import { state } from '@markless/core';
import { Words } from './words.tsrx';

/** <Words> is not on the page until the press; `note` is a constant. */
export default function Page() @{
	let open = state(false);
	<main>
		<button type="button" data-open="" onClick={() => (open = !open)}>Open</button>
		@if (open) { <section><Words words={['koala', 'wombat']} note="" /></section> }
	</main>
}
