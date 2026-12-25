import { state } from '@markless/core';
import { List } from './list.tsrx';

/** <List> is not on the page until the press. */
export default function Page() @{
	let open = state(false);
	<main>
		<button type="button" data-open="" onClick={() => (open = !open)}>Open</button>
		@if (open) { <section><List words={['koala', 'wombat']} /></section> }
	</main>
}
