import type { MiddlewareHttpContext } from '@markless/router';

// Redirects by cookie, as an auth guard or a finished step does, so a page already shown answers a redirect later.
export default function guard(http: MiddlewareHttpContext) {
	const cookies = http.request.headers.get('cookie') ?? '';
	const { pathname, search } = http.url;
	if (pathname === '/server-read-account' && cookies.includes('signed-out=guard'))
		return new Response(null, {
			status: 302,
			headers: { location: '/server-read-sign-in?from=guard' },
		});
	if (pathname === '/server-read-steps' && !search && cookies.includes('step-done'))
		return new Response(null, { status: 302, headers: { location: '/server-read-steps?step=2' } });
	if (pathname === '/server-read-address-page' && search === '?page=2') {
		if (cookies.includes('signed-out=guard'))
			return new Response(null, { status: 302, headers: { location: '/server-read-sign-in?from=page-2' } });
		if (cookies.includes('one-page'))
			return new Response(null, { status: 302, headers: { location: '?page=1' } });
	}
}
