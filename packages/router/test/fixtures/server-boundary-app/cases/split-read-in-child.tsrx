import { state } from '@markless/core';
import { QuoteReader } from '../components/quote-reader.tsrx';

export default function SavingParentOfReader() @{
	let status = state('idle');

	<main>
		<QuoteReader />
		<button type="button" data-save onClick={async () => {
			await fetch('/api/save', { method: 'POST' });
			status = 'saved';
		}}>{'Save'}</button>
		<span data-status>{status}</span>
	</main>
}
