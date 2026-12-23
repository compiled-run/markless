import type { PageProps } from '@markless/router';

export default function Chosen({ http }: PageProps) @{
	const requestId = (http.locals as { requestId?: string }).requestId ?? 'none';
	http.response.headers.set('cache-control', 'public, max-age=60');

	<main data-page="visitor-chosen">
		<p>{requestId}</p>
	</main>
}
