import { computed, state } from '@markless/core';
import { Groups } from './groups.tsrx';
import { List } from './list.tsrx';

/** The same, opened inside a loaded page. */
export default function TryPage() @{
	const page = computed(async () => ({ words: ['koala', 'wombat', 'panda'] }));
	let open = state(false);
	@try {
		<main>
			<button type="button" data-open="" onClick={() => (open = !open)}>Open</button>
			@if (open) { <section><List words={['koala', 'wombat']} /><Groups words={page.words} /></section> }
		</main>
	} @pending {
		<p>loading</p>
	}
}
