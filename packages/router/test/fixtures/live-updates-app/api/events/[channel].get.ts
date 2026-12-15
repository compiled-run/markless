import type { EndpointHttpContext } from '@markless/router';
import { eventStream } from '../../server/channels.ts';

export default function events({ params }: EndpointHttpContext<{ channel: string }>) {
	return eventStream(params.channel);
}
