import { computed } from '@markless/core';
import type { PageProps } from '@markless/router';
import { findItem } from '../../server/pages.ts';

export default function Item({ params }: PageProps<{ id: string }>) @{
	const item = computed(async () => findItem(params.id));

	<main>
		@try {
			<p data-item>{item}</p>
		} @pending {
			<p>Loading</p>
		}
		<a data-item-two href="/items/2">{'Two'}</a>
		<button type="button" data-save onClick={() => fetch('/api/page-rows', { method: 'POST' })}>{'Add'}</button>
	</main>
}
