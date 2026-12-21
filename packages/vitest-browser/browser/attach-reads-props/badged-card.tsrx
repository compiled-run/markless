import { state } from '@markless/core';
import type { Card } from './card.tsrx';

// The arm holds an @if of its own, so the browser renders it by running the arm.
export function BadgedCardView({ card }: { readonly card: Card | null }) @{
	let hidden = state('');

	<section>
		@if (card && hidden !== card.id) {
			<p
				data-card
				attach={(p) => {
					p.setAttribute('data-attached', String(card?.id));
					const press = () => (hidden = card.id);
					p.addEventListener('dblclick', press);
					return () => p.removeEventListener('dblclick', press);
				}}
				onVisible={() => {}}
			>
				@if (card.text) {
					<b>{card.text}</b>
				}
			</p>
		}
		<output data-hidden>{hidden}</output>
	</section>
}
