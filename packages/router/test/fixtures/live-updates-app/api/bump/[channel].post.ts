import type { EndpointHttpContext } from '@markless/router';
import { bump } from '../../server/channels.ts';

export default function bumpChannel({ params }: EndpointHttpContext<{ channel: string }>) {
	return Response.json(bump(params.channel));
}
