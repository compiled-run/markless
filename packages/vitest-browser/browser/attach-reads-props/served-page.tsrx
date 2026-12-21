import { state } from '@markless/core';
import { CardView, type Card } from './card.tsrx';

export default function ServedPage() @{
	let card = state<Card | null>({ id: 'c0', text: 'Served' });

	<main>
		<button type="button" data-show onClick={() => (card = { id: 'c1', text: 'Hello' })}>Show</button>
		<CardView card={card} />
	</main>
}
