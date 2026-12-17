import { computed } from '@markless/core';
import { loadBoard } from '../lib/board.ts';

// The board's load on a page that does not say a shared cache may keep it.
export default function Plain() @{
	const board = computed(async () => loadBoard('plain'));

	<main data-page="plain">
		@try {
			<p data-board>{board.viewer}: {board.writes}</p>
		} @pending {
			<p data-pending>loading</p>
		}
	</main>
}
