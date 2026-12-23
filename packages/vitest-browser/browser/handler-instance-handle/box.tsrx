import { element } from '@markless/core';

export function Box() @{
	const field = element<HTMLDivElement>();

	<div el={field} data-box onClick={() => field?.setAttribute('data-hit', '1')}>box</div>
}

export function Panel() @{
	const field = element<HTMLDivElement>();

	<section>
		<div el={field} data-panel>panel</div>
		<button data-mark onClick={() => field?.setAttribute('data-hit', '1')}>mark</button>
	</section>
}
