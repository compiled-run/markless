import { computed } from '@markless/core';
import { loadBoard } from '../lib/load.ts';

// A page whose value settles well after its head, so it is still streaming when its changes connection opens.
export default function Long() @{
	const board = computed(async () => {
		await new Promise((resolve) => setTimeout(resolve, 1500));
		return loadBoard('long');
	});

	<main data-page="long">
		@try {
			<p data-board>{board.viewer}: {board.writes}</p>
		} @pending {
			<p data-pending>loading</p>
		}
	</main>
}
