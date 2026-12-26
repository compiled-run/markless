import type { MiddlewareHttpContext } from '@markless/router';

export default function pages({ response, url }: MiddlewareHttpContext) {
	if (url.searchParams.get('q') === 'kept')
		response.headers.set('cache-control', 'private, max-age=60');
}
