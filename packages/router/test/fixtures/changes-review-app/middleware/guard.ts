import type { MiddlewareHttpContext } from '@markless/router';
import { roleOf, sessionUser } from '../server/ledger.ts';

export default function guard(http: MiddlewareHttpContext) {
	const cookie = http.request.headers.get('cookie');
	// A shared cache may keep the public board for a minute, as many apps let a CDN do for a page anyone can see.
	if (http.url.pathname === '/board') http.response.headers.set('cache-control', 'public, s-maxage=60');
	if (!http.url.pathname.startsWith('/admin')) return;
	if (/(?:^|; )role=admin(?:;|$)/.test(cookie ?? '') || roleOf(sessionUser(cookie)) === 'admin') return;
	return new Response(null, { status: 302, headers: { location: '/' } });
}
