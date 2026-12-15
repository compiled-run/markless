import type { EndpointHttpContext } from '@markless/router';
import { stats } from '../../server/channels.ts';

export default function channelStats({ params }: EndpointHttpContext<{ channel: string }>) {
	return Response.json(stats(params.channel));
}
