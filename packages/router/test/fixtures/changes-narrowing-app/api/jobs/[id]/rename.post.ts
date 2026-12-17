import type { EndpointHttpContext } from '@markless/router';
import { rename } from '../../../server/ledger.ts';

export default function renameJob(http: EndpointHttpContext<{ id: string }>) {
	rename(http.params.id, `renamed ${http.params.id}`);
	return new Response(null, { status: 204 });
}
