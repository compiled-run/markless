import { state } from '@markless/core';

export function Icon({ label }: { label: string }) @{
	let presses = state(0);
	<button type="button" data-icon="" onClick={() => presses++}>{`${label} ${presses}`}</button>
}
