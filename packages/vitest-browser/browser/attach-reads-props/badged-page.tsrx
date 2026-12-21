import { state } from '@markless/core';
import type { Card } from './card.tsrx';
import { BadgedCardView } from './badged-card.tsrx';

export default function BadgedPage() @{
	let card = state<Card | null>(null);

	<main>
		<button type="button" data-show onClick={() => (card = { id: 'c1', text: 'Hello' })}>Show</button>
		<BadgedCardView card={card} />
	</main>
}
