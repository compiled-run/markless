import { state } from '@markless/core';
import { Mark } from './mark.tsrx';

type Card = { readonly kind: string; readonly title: string } | null;

export default function CardPage() @{
	let card = state<Card>({ kind: 'plus', title: 'One' });
	let presses = state(0);

	<main>
		@if (card) {
			<p data-card>
				<Mark kind={card.kind} />
				{card.title}
			</p>
		}
		<button type="button" data-close onClick={() => { card = null; }}>Close</button>
		<button type="button" data-open onClick={() => { card = { kind: 'minus', title: 'Two' }; }}>Open</button>
		<button type="button" data-other onClick={() => { card = { kind: 'other', title: 'Three' }; }}>Other</button>
		<button type="button" data-press onClick={() => presses++}>{presses}</button>
	</main>
}
