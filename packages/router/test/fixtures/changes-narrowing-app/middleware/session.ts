import type { MiddlewareHttpContext } from '@markless/router';
import { sessionUser } from '../server/ledger.ts';

// Job pages are for signed-in people: the session is looked up in the database on every request.
export default function session(http: MiddlewareHttpContext) {
	if (!http.url.pathname.startsWith('/jobs')) return;
	const token = /(?:^|; )session=([\w-]+)/.exec(http.request.headers.get('cookie') ?? '')?.[1];
	if (!sessionUser(token)) return new Response(null, { status: 302, headers: { location: '/help' } });
}
