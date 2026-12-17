import type { EndpointHttpContext } from '@markless/router';
import { endSession } from '../server/ledger.ts';

export default function logout(http: EndpointHttpContext) {
	endSession(http.request.headers.get('cookie'));
	return new Response(null, { status: 204, headers: { 'set-cookie': 'session=; Path=/; Max-Age=0' } });
}
