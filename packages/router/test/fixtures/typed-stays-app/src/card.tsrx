import type { Children } from '@markless/core';

export default function Card({ start, children }: { readonly start: string; readonly children?: Children }) @{
	<section>
		<input name="amount" aria-label="Amount" value={start} data-card-field />
		{children}
	</section>
}
