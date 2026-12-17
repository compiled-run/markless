import type { EndpointHttpContext } from '@markless/router';
import { runsOf } from '../server/ledger.ts';

export default function runs(http: EndpointHttpContext) {
	return Response.json({ runs: runsOf(http.url.searchParams.get('page') ?? '') });
}
