import type { MiddlewareHttpContext } from '@markless/router';
import { roleOf, sessionUser } from '../server/ledger.ts';

// An auth guard on a section of the site, as many apps write one: a role cookie, or a server-side session whose user is an admin.
export default function guard(http: MiddlewareHttpContext) {
	const cookie = http.request.headers.get('cookie');
	if (http.url.pathname === '/me') http.response.headers.append('set-cookie', 'visited=1; Path=/');
	if (!http.url.pathname.startsWith('/admin')) return;
	if (/(?:^|; )role=admin(?:;|$)/.test(cookie ?? '') || roleOf(sessionUser(cookie)) === 'admin') return;
	return new Response(null, { status: 302, headers: { location: '/' } });
}
