import type { EndpointHttpContext } from '@markless/router';
import { waitAt } from '../src/gates.ts';
import { addTodoOnServer, holdNextRead } from '../src/todos.ts';

// One form is refused, but only once a test opens its gate; the other is saved at once, back to its page.
export default async function shelf({ request, url }: EndpointHttpContext): Promise<Response> {
	const form = await request.formData();
	const title = String(form.get('title'));
	if (form.get('kind') === 'refused') {
		await waitAt('refusal');
		return new Response(`${title} was refused.`, { status: 422 });
	}
	if (title.includes('wait')) holdNextRead();
	addTodoOnServer(title);
	return new Response(null, { status: 303, headers: { location: url.searchParams.get('to') ?? '/' } });
}
