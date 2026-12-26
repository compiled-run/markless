import { computed } from '@markless/core';
import type { PageProps } from '@markless/router';
import { loadTickets } from '../src/tickets.ts';

export default function Tickets({ url }: PageProps) @{
	const status = computed(() => url.searchParams.get('status') ?? 'open');
	const tickets = computed(async () => await loadTickets(status));

	<main>
		<p data-status>{status}</p>
		@try {
			<section>
				<form method="post" action="/api/tickets?status=open" data-query-form>
					<input name="title" aria-label="Title" data-query-title />
					<button type="submit" data-query-submit>Add</button>
				</form>
				<ul data-tickets>
					@for (const ticket of tickets; key ticket.id) {
						<li>{ticket.title}</li>
					}
				</ul>
			</section>
		} @pending {
			<p data-pending>Loading</p>
		} @catch (error) {
			<p data-error>{error.message}</p>
		}
	</main>
}
