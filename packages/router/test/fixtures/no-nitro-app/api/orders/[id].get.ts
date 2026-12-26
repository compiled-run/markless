import type { EndpointHttpContext } from '@markless/router';

export default function order({ params }: EndpointHttpContext) {
	return Response.json({ id: params.id });
}
