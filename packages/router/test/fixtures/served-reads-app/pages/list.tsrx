import { computed } from '@markless/core';
import { loadRows } from '../src/rows.ts';

export default function ListPage() @{
	const users = computed(async () => loadRows());

	<main>
		@try {
			<ul data-list>
				@for (const user of users; key user.id) {
					<li>{user.name}</li>
				}
			</ul>
		} @pending {
			<p>Loading</p>
		}
	</main>
}
