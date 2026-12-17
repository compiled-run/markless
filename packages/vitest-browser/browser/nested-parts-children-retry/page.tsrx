import { computed, state } from '@markless/core';
import { Drawer } from './drawer.tsrx';
import { loadList } from './service.ts';

export function ListWithDrawer() @{
	let openKey = state('job-12');
	const list = computed(async () => await loadList());

	<main>
		@try {
			<ul data-list>
				@for (const item of list; key item) {
					<li>{item}</li>
				}
			</ul>
		} @pending {
			<p data-pending>Loading</p>
		} @catch (error, reset) {
			<p data-error>
				{error.message}
				<button type="button" data-reset onClick={reset}>Try again</button>
			</p>
		}
		<Drawer isShown={openKey !== ''} label="The open item">
			<p data-ticket>ticket 12</p>
		</Drawer>
	</main>
}
