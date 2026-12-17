import type { EndpointHttpContext } from '@markless/router';
import { addCard } from '../../../server/boards.ts';

export default function card(http: EndpointHttpContext<{ id: string }>) {
	addCard(http.params.id, 'new card');
	return new Response(null, { status: 204 });
}
