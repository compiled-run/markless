import { computed, state } from '@markless/core';
import type { PageProps } from '@markless/router';
import { loadPlainCard } from '../lib/plain.ts';

// A public page whose loaded card links to the page's own origin, and whose loads cannot read the request.
export default function Plain({ http }: PageProps) @{
	http.response.headers.set('cache-control', 'public, s-maxage=60');
	const origin = state(http.url.origin);
	const card = computed(async () => loadPlainCard(origin));

	<main data-page="plain">
		@try {
			<a data-link href={card.link}>{card.total}</a>
		} @pending {
			<p data-pending>loading</p>
		}
	</main>
}
