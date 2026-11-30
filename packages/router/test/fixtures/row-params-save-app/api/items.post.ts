import { items } from '../src/store.ts';
export default async function add({ request }: import('@markless/router').EndpointHttpContext) {
	const title = String((await request.formData()).get('title') ?? 'x');
	const id = `n${items.length}`;
	items.push({ id, title });
	return new Response(null, { status: 303, headers: { location: `/kody/items/${id}` } });
}
