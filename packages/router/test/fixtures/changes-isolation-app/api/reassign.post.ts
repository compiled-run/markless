import type { EndpointHttpContext } from '@markless/router';
import { reassign } from '../server/ledger.ts';

export default function reassignJob(http: EndpointHttpContext) {
	reassign(http.url.searchParams.get('id') ?? '', http.url.searchParams.get('owner') ?? '');
	return new Response(null, { status: 204 });
}
