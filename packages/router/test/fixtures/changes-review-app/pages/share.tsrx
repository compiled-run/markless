import { computed, state } from '@markless/core';
import type { PageProps } from '@markless/router';
import { loadCard } from '../lib/load.ts';

// A public page whose loaded card carries an absolute link built from the page's own address, as share links and canonical URLs are.
export default function Share({ http }: PageProps) @{
	http.response.headers.set('cache-control', 'public, s-maxage=60');
	const origin = state(http.url.origin);
	const card = computed(async () => loadCard(origin));

	<main data-page="share">
		@try {
			<a data-link href={card.link}>{card.total}</a>
		} @pending {
			<p data-pending>loading</p>
		}
	</main>
}
