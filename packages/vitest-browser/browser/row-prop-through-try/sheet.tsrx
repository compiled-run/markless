import SheetTickets from './sheet-tickets.tsrx';

export default function Sheet({ ids, address }: { readonly ids: string[]; readonly address: string }) @{
	<section>
		<SheetTickets ids={ids} address={address} />
	</section>
}
