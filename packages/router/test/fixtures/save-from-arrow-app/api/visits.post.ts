import type { EndpointHttpContext } from '@markless/router';
import { visitsOnServer } from '../src/visits.ts';

export default function addVisit({ url }: EndpointHttpContext): Response {
	const room = url.searchParams.get('room') ?? '';
	const count = visitsOnServer(room, 1);
	// A form gets sent back to the page it is on, with or without JavaScript.
	if (url.searchParams.has('form')) return new Response(null, { status: 303, headers: { location: `/${room}` } });
	return Response.json(count);
}
