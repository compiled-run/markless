import { state } from '@markless/core';

export default function Panel() @{
	let shown = state(true);
	let count = state(1);
	<main>
		<button type="button" data-toggle onClick={() => { shown = !shown; }}>Toggle</button>
		<button type="button" data-more onClick={() => { count++; }}>More</button>
		@if (shown) {
			const many = count > 1;
			<section>
				@if (many) { <b>many</b> } @else { <b>one</b> }
				@if (count > 2) { <b>over two</b> } @else if (count > 1) { <b>two</b> } @else { <b>under two</b> }
			</section>
		}
	</main>
}
