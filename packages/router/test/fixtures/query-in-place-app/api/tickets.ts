import type { EndpointHttpContext } from '@markless/router';
import { ticketsOnServer } from '../src/tickets.ts';

export default function tickets({ url }: EndpointHttpContext): Response {
	const status = url.searchParams.get('status') ?? 'open';
	return Response.json(
		ticketsOnServer().filter((ticket) => ticket.status === status),
		{ headers: { 'cache-control': 'no-store' } },
	);
}
