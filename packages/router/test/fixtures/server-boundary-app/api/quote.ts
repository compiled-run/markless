import type { EndpointHttpContext } from '@markless/router';
import { quoteTotal } from '../server/vendors.ts';

export default async function quote({ url }: EndpointHttpContext) {
	return Response.json({ total: await quoteTotal(Number(url.searchParams.get('jobs') ?? 1)) });
}
