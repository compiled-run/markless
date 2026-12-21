import { state } from '@markless/core';

export type Card = { readonly id: string; readonly text: string };

export function CardView({ card }: { readonly card: Card | null }) @{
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
				{card.text}
			</p>
		}
		<output data-hidden>{hidden}</output>
	</section>
}
