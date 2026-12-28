import type { MiddlewareHttpContext } from '@markless/router';

export default function guard(http: MiddlewareHttpContext) {
	if (http.url.searchParams.has('broken') || http.url.pathname.endsWith('/broken'))
		throw new Error('The session store is down (secret-7c1).');
}
