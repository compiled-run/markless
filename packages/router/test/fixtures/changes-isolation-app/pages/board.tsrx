import { computed } from '@markless/core';
import type { PageProps } from '@markless/router';
import { loadBoard } from '../lib/board.ts';

// A public page: its own cache-control lets a shared cache keep it for a minute.
export default function Board({ http }: PageProps) @{
	http.response.headers.set('cache-control', 'public, s-maxage=60');
	const board = computed(async () => loadBoard('board'));

	<main data-page="board">
		@try {
			<p data-board>{board.viewer}: {board.writes}</p>
		} @pending {
			<p data-pending>loading</p>
		}
	</main>
}
