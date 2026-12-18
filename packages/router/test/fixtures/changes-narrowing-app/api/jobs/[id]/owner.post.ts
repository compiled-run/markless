import type { EndpointHttpContext } from '@markless/router';
import { setOwner } from '../../../server/ledger.ts';

export default function changeOwner(http: EndpointHttpContext<{ id: string }>) {
	setOwner(http.params.id, `owner of ${http.params.id}`);
	return new Response(null, { status: 204 });
}
