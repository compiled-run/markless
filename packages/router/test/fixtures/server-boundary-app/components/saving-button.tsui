import { state } from '@markless/core';

export function SavingButton() @{
	let status = state('idle');

	<>
		<button type="button" data-save onClick={async () => {
			await fetch('/api/save', { method: 'POST' });
			status = 'saved';
		}}>{'Save'}</button>
		<span data-status>{status}</span>
	</>
}
