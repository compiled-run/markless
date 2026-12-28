import type { EndpointHttpContext } from '@markless/router';

export default async function pick({ request, url }: EndpointHttpContext): Promise<Response> {
	const picked = (await request.formData()).get('pick');
	if (picked !== '1') return new Response(`Pick ${picked} is taken.`, { status: 422 });
	return Response.redirect(new URL(`/picked/${picked}`, url), 303);
}
