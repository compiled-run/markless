import { shared, state } from '@markless/core';
import { fill } from './fill.ts';

export const basket = shared(() => {
	const contents = state({ count: 0, note: 'empty' });
	return { ...contents };
});

export default function BasketPage() @{
	<section>
		<output data-count>{basket.count}</output>
		<output data-note>{basket.note}</output>
		<button type="button" data-fill onClick={() => fill(basket)}>Fill</button>
	</section>
}
