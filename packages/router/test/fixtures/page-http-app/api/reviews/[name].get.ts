import type { EndpointHttpContext } from '@markless/router';
import { reviews } from '../../server/db.ts';
import { signedIn } from '../../server/session.ts';

export default async function list({ params, request, url }: EndpointHttpContext<{ name: string }>) {
	if (!signedIn(request)) return new Response('Sign in to read reviews.', { status: 401 });
	const page = Number(url.searchParams.get('page') ?? 1);
	return Response.json(await reviews(params.name, page));
}
