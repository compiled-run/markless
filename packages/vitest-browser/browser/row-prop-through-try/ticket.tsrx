import { computed } from '@markless/core';
import TicketBody from './ticket-body.tsrx';

export default function Ticket({ id, address }: { readonly id: string; readonly address: string }) @{
	const found = computed(async () => {
		await new Promise((resolve) => setTimeout(resolve, 20));
		return { title: `Job ${id}` };
	});

	<div data-ticket={id}>
		@try {
			<TicketBody title={found.title} address={address} />
		} @pending {
			<p>Loading</p>
		}
	</div>
}
