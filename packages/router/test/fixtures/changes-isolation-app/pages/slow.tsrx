import { computed } from '@markless/core';
import type { PageProps } from '@markless/router';
import { loadBoard } from '../lib/board.ts';

// A public page whose value settles after its head goes out, so it streams.
export default function Slow({ http }: PageProps) @{
	http.response.headers.set('cache-control', 'public, s-maxage=60');
	const board = computed(async () => {
		await new Promise((resolve) => setTimeout(resolve, 80));
		return loadBoard('slow');
	});

	<main data-page="slow">
		@try {
			<p data-board>{board.viewer}: {board.writes}</p>
		} @pending {
			<p data-pending>loading</p>
		}
	</main>
}
