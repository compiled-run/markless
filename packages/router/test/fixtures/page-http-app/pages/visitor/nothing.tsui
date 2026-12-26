import type { PageProps } from '@markless/router';

export default function Nothing({ http }: PageProps) @{
	const path = http.url.pathname;
	http.response.headers.set('x-nothing', 'read');

	<main data-page="visitor-nothing">
		<p>{path}</p>
	</main>
}
