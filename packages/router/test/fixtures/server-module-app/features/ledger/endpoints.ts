import type { EndpointHttpContext } from '@markless/router';
import { readCount } from '../../server/counter.ts';

export function entryEndpoint({ params }: EndpointHttpContext<{ id: string }>) {
	return Response.json({ entry: params.id, count: readCount() });
}

export const totalEndpoint = ({ url }: EndpointHttpContext) =>
	Response.json({ total: readCount(), path: url.pathname });
