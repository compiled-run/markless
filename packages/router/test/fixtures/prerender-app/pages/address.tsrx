import { state } from '@markless/core';
import type { PageProps } from '@markless/router';

export default function Address({ url }: PageProps) @{
	let shared = state('');
	const parts = state([{ id: 'path' }, { id: 'query' }]);

	<main data-page="address">
		<p data-path>{url.pathname}</p>
		<button type="button" data-share onClick={() => (shared = url.href)}>Share</button>
		<p data-shared>{shared}</p>
		<ul>
			@for (const part of parts; key part.id) {
				<li data-part={part.id}>{part.id}</li>
			}
		</ul>
	</main>
}
