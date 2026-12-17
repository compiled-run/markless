import { computed, state } from '@markless/core';
import CloseSheet from './close-sheet.tsrx';

export default function ClosePage() @{
	let list = state('/jobs');
	const closeHref = computed(() => `${list}?view=all`);
	const opened = computed(() => ({ closeHref: `${list}?open=none`, label: 'The open job' }));

	<main>
		<button type="button" data-list onClick={() => (list = '/queue')}>Queue</button>
		<CloseSheet name="whole" closeHref={closeHref} />
		<CloseSheet name="field" closeHref={opened.closeHref} />
	</main>
}
