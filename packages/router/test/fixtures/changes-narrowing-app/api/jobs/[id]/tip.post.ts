import type { EndpointHttpContext } from '@markless/router';
import { tip } from '../../../server/ledger.ts';

export default function addTip(http: EndpointHttpContext<{ id: string }>) {
	tip(http.params.id, 50);
	return new Response(null, { status: 204 });
}
