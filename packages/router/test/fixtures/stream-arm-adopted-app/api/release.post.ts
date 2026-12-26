import type { EndpointHttpContext } from '@markless/router';
import { releaseReads } from '../server/held.ts';

export default async function release({ request }: EndpointHttpContext): Promise<Response> {
	releaseReads(await request.text());
	return new Response(null, { status: 204 });
}
