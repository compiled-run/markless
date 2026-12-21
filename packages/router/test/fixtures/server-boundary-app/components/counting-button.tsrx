import { state } from '@markless/core';

export function CountingButton() @{
	let presses = state(0);

	<>
		<button type="button" data-count onClick={() => presses++}>{'Count'}</button>
		<span data-presses>{presses}</span>
	</>
}
