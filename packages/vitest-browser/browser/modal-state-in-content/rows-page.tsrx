import { modal } from '../../../headless/components/src/index.ts';
import Ticket from './ticket.tsrx';

export default function RowsPage() @{
	const ids = ['one', 'two'];

	<modal.root>
		<modal.trigger data-trigger>Open</modal.trigger>
		<modal.backdrop>
			<modal.content data-surface="sheet">
				<div>
					@for (const id of ids; key id) {
						<Ticket id={id} />
					}
				</div>
			</modal.content>
		</modal.backdrop>
	</modal.root>
}
