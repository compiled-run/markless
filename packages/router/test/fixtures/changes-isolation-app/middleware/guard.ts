import type { MiddlewareHttpContext } from '@markless/router';

// An auth guard on a section of the site, as many apps write one.
export default function guard(http: MiddlewareHttpContext) {
	const cookie = http.request.headers.get('cookie') ?? '';
	if (http.url.pathname.startsWith('/admin') && !/(?:^|; )role=admin(?:;|$)/.test(cookie))
		return new Response(null, { status: 302, headers: { location: '/' } });
}
