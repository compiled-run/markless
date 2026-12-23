import { QuoteReader } from '../components/quote-reader.tsrx';
import { SavingButton } from '../components/saving-button.tsrx';

export default function ReaderBesideSavingSibling() @{
	<main>
		<QuoteReader />
		<SavingButton />
	</main>
}
