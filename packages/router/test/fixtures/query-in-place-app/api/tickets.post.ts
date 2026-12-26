import type { EndpointHttpContext } from '@markless/router';
import { ticketsOnServer } from '../src/tickets.ts';

// A form body in, 303 to the list of the status its action's query names.
export default async function addTicket({ request, url }: EndpointHttpContext): Promise<Response> {
	const form = await request.formData();
	const status = url.searchParams.get('status') ?? 'open';
	const tickets = ticketsOnServer();
	tickets.push({ id: tickets.length + 1, title: String(form.get('title') ?? ''), status });
	return new Response(null, { status: 303, headers: { location: `/tickets?status=${status}` } });
}
