import { computed, state } from '@markless/core';
import type { PageProps } from '@markless/router';
import { loadReviews } from '../../src/reviews.ts';

export default function Recipe({ params }: PageProps<{ name: string }>) @{
	let page = state(1);
	const reviews = computed(async () => loadReviews(params.name, page));

	<main>
		<h1>{params.name}</h1>
		@try {
			@for (const review of reviews; key review.id) {
				<p>{review.text}</p>
			}
		} @pending {
			<p>Loading reviews…</p>
		} @catch (error) {
			<p>Couldn't load the reviews: {error.message}</p>
		}
		<button onClick={() => page++}>Older reviews</button>
	</main>
}
