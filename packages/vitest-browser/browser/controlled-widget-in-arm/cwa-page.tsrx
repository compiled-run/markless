import { state } from '@markless/core';
import Fold from './cwa-fold.tsrx';

export default function CwaPage() @{
	let isShown = state(false);
	const names = ['first', 'second'];

	<main>
		<button type="button" data-show onClick={() => (isShown = !isShown)}>Show</button>
		<Fold name="served" />
		@if (isShown) {
			<div>
				<Fold name="drawn" />
				@for (const name of names; key name) {
					<Fold name={name} />
				}
			</div>
		}
	</main>
}
