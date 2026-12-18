import Ticket from './ticket.tsrx';

export default function SheetTickets({ ids, address }: { readonly ids: string[]; readonly address: string }) @{
	<div data-sheet>
		@for (const id of ids; key id) {
			<Ticket id={id} address={address} />
		}
	</div>
}
