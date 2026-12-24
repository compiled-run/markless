import { state } from '@markless/core';
import type { PageProps } from '@markless/router';

export default function Address({ url }: PageProps) @{
	let shared = state('');

	<main data-page="address">
		<p data-path>{url.pathname}</p>
		<button type="button" data-share onClick={() => (shared = url.href)}>Share</button>
		<p data-shared>{shared}</p>
	</main>
}
