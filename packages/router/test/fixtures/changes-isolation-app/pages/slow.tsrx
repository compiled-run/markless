import { computed } from '@markless/core';
import type { PageProps } from '@markless/router';
import { MARKLESS_PENDING_SETTLE_DEADLINE_MS } from '@markless/web/fns/pending-timing';
import { loadBoard } from '../lib/load.ts';

// A public page whose value settles after the first send's deadline, so it streams.
export default function Slow({ http }: PageProps) @{
	http.response.headers.set('cache-control', 'public, s-maxage=60');
	const board = computed(async () => {
		await new Promise((resolve) => setTimeout(resolve, MARKLESS_PENDING_SETTLE_DEADLINE_MS + 50));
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
