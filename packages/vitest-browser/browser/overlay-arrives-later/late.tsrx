import { computed } from '@markless/core';
import { Sheet } from './sheet.tsrx';

export default function Late() @{
	const late = computed(async () => 'late');
	<main>
		@try { <div><i>{late}</i><Sheet name="only" /></div> } @pending { <p>wait</p> }
	</main>
}
