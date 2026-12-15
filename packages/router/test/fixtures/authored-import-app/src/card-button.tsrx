import { state } from '@markless/core';

export default function CardButton() @{
	let card = state('original');
	<p>
		<button
			type="button"
			data-card
			onClick={async () => {
				await import('./lazy-card.tsrx');
				card = 'card ready';
			}}
		>Card</button>
		<output data-card-text>{card}</output>
	</p>
}
