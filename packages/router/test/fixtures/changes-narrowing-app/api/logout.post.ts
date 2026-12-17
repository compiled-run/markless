import type { EndpointHttpContext } from '@markless/router';
import { endSession } from '../server/ledger.ts';

export default function logout(http: EndpointHttpContext) {
	endSession(/(?:^|; )session=([\w-]+)/.exec(http.request.headers.get('cookie') ?? '')?.[1]);
	return new Response(null, { status: 204 });
}
