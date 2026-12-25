import { computed, state } from '@markless/core';
import { Icon } from './icon.tsrx';
import { Words } from './words.tsrx';

/** One press opens two @ifs of a loaded page, each with a component in it. */
export default function Page() @{
	const page = computed(async () => ({ first: 'koala' }));
	let editing = state(false);
	@try {
		<main>
			<button type="button" data-edit="" onClick={() => (editing = !editing)}>Edit</button>
			@if (editing) { <div><Words first={page.first} /></div> }
			@if (editing) { <p>Cancel <Icon label="x" /></p> }
		</main>
	} @pending {
		<p>loading</p>
	}
}
