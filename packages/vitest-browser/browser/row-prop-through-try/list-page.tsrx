import { computed, state } from '@markless/core';
import Sheet from './sheet.tsrx';

export default function ListPage() @{
	let open = state<string | null>('7');
	const address = computed(() => (open === null ? '/jobs' : `/jobs?open=${open}`));
	const ids = computed(() => (open === null ? [] : [open]));

	<main>
		<button type="button" data-close onClick={() => (open = null)}>Close</button>
		<button type="button" data-open="6" onClick={() => (open = '6')}>Open 6</button>
		<button type="button" data-open="5" onClick={() => (open = '5')}>Open 5</button>
		<Sheet ids={ids} address={address} />
	</main>
}
