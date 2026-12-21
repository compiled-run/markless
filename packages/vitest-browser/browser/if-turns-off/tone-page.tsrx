import { state } from '@markless/core';

type Alert = { readonly id: number; readonly tone: string; readonly text: string };

function Banner({ alert }: { readonly alert: Alert | null }) @{
	let hidden = state(0);

	<aside>
		@if (alert && hidden !== alert.id) {
			<div data-alert>
				<button type="button" data-hide onClick={() => (hidden = alert.id)}>Hide</button>
				@if (alert.tone === 'warn') {
					<strong>!</strong>
				} @else if (alert.tone === 'info') {
					<em>i</em>
				} @else {
					<small>-</small>
				}
				<span>{alert.text}</span>
			</div>
		}
	</aside>
}

export default function TonePage() @{
	let alert = state<Alert | null>(null);

	<div>
		<button type="button" data-raise onClick={() => (alert = { id: 7, tone: 'info', text: 'Heads up' })}>Raise</button>
		<Banner alert={alert} />
	</div>
}
