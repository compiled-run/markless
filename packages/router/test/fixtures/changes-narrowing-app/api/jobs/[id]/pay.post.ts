import type { EndpointHttpContext } from '@markless/router';
import { pay } from '../../../server/ledger.ts';

export default function payment(http: EndpointHttpContext<{ id: string }>) {
	pay(http.params.id, 100);
	return new Response(null, { status: 204 });
}
