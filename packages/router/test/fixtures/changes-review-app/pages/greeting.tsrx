import { computed } from '@markless/core';
import type { PageProps } from '@markless/router';
import { loadGreeting } from '../lib/greeting.ts';

// A public page whose load reads the visitor's language from the request.
export default function Greeting({ http }: PageProps) @{
	http.response.headers.set('cache-control', 'public, s-maxage=60');
	const greeting = computed(async () => loadGreeting());

	<main data-page="greeting">
		@try {
			<p data-greeting>{greeting.text}</p>
		} @pending {
			<p data-pending>loading</p>
		}
	</main>
}
