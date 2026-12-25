import type { EndpointHttpContext } from '@markless/router';
import { visitsOnServer } from '../src/saves-from/visits.ts';

export default function visits({ url }: EndpointHttpContext): Response {
	return Response.json(visitsOnServer(url.searchParams.get('room') ?? ''), {
		headers: { 'cache-control': 'no-store' },
	});
}
