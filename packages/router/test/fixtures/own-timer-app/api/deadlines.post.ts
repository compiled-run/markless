import type { EndpointHttpContext } from '@markless/router';
import { store } from '../server/store.ts';

export default async function addDeadline({ request }: EndpointHttpContext) {
	const { runAt } = (await request.json()) as { runAt: number };
	return Response.json(await store('rows', { runAt }));
}
