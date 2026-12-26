import type { EndpointHttpContext } from '@markless/router';
import { visitsOnServer } from '../src/visits.ts';

export default function addVisit({ url }: EndpointHttpContext): Response {
	return Response.json(visitsOnServer(url.searchParams.get('room') ?? '', 1));
}
