import { loadQuoteTotal } from '../lib/quotes.ts';

export function quoteFor(jobs: number): Promise<number> {
	return loadQuoteTotal(jobs);
}

export default function PlainExportSplit() @{
	<main>
		<p>Split quotes</p>
	</main>
}
