import { computed } from '@markless/core';
import type { PageProps } from '@markless/router';
import { loadCards } from '../../lib/memory.ts';

export default function Board({ params }: PageProps<{ id: string }>) @{
	const cards = computed(async () => loadCards(params.id));

	<main data-page="board">
		@try {
			<p data-cards>{cards.join(', ')}</p>
		} @pending {
			<p data-pending>loading</p>
		}
	</main>
}
