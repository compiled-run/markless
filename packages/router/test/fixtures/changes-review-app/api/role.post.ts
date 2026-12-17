import type { EndpointHttpContext } from '@markless/router';
import { setRole } from '../server/ledger.ts';

export default function changeRole(http: EndpointHttpContext) {
	setRole(http.url.searchParams.get('user') ?? '', http.url.searchParams.get('role') ?? '');
	return new Response(null, { status: 204 });
}
