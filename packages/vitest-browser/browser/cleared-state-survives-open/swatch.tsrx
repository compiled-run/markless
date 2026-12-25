import { state } from '@markless/core';

export function Swatch() @{
	let picked = state<string | undefined>('red');
	<div>
		<b data-picked="">{picked ?? 'none'}</b>
		<button type="button" data-clear="" onClick={() => (picked = undefined)}>clear</button>
	</div>
}
