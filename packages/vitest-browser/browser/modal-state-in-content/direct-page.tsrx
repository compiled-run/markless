import { modal } from '../../../headless/components/src/index.ts';
import Ticket from './ticket.tsrx';

export default function DirectPage() @{
	<section>
		<modal.root>
			<modal.trigger data-trigger>Open</modal.trigger>
			<modal.backdrop>
				<modal.content data-surface="sheet">
					<Ticket id="one" />
				</modal.content>
			</modal.backdrop>
		</modal.root>
	</section>
}
