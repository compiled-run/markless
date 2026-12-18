import { computed, state } from '@markless/core';
import { loadRows } from '../src/rows.ts';

export default function ListTogglePage() @{
	const users = computed(async () => loadRows());
	let loud = state(false);

	<main>
		@try {
			<ul data-list>
				@for (const user of users; key user.id) {
					<li>{loud ? user.name.toUpperCase() : user.name}</li>
				}
			</ul>
		} @pending {
			<p>Loading</p>
		}
		<button type="button" data-show onClick={() => (loud = !loud)}>Shout</button>
	</main>
}
