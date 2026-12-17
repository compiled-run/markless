import { computed } from '@markless/core';
import type { PageProps } from '@markless/router';
import { loadBoard } from '../lib/board.ts';

// Says public, but reads the request it answers, so the build knows its answer can differ by visitor.
export default function Greeting({ http }: PageProps) @{
	http.response.headers.set('cache-control', 'public, s-maxage=60');
	if (http.request.headers.get('accept-language') === 'none') http.response.status = 406;
	const board = computed(async () => loadBoard('greeting'));

	<main data-page="greeting">
		@try {
			<p data-board>{board.viewer}: {board.writes}</p>
		} @pending {
			<p data-pending>loading</p>
		}
	</main>
}
