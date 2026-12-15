import type { EndpointHttpContext } from '@markless/router';
import { read } from '../../server/channels.ts';

export default function job({ params }: EndpointHttpContext<{ channel: string }>) {
	return Response.json(read(params.channel));
}
