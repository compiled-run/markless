import { computed } from '@markless/core';
import type { PageProps } from '@markless/router';
import Tag from '../src/tag.tsrx';
import Rows from '../src/rows.tsrx';
import CouldNotLoad from '../src/could-not-load.tsrx';

function slides(http: { readonly request: Request }): boolean {
	return http.request.headers.get('sec-fetch-mode') === 'cors';
}

export default function RetryPage({ url, http }: PageProps) @{
	const isSliding = slides(http);
	const list = computed(async () => {
		if (import.meta.env.SSR) throw new Error('down');
		return { items: ['a', 'b'], path: url.pathname };
	});

	<main>
		@try {
			<section>
				<Rows items={list.items} />
				<p data-path>{list.path}</p>
			</section>
		} @catch (error, reset) {
			<CouldNotLoad onRetry={reset} />
		}
		<Tag mode={isSliding} />
	</main>
}
