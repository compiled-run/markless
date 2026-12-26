import { computed } from '@markless/core';
import { Link, type PageProps } from '@markless/router';

const CARDS = [
	{ id: 1, title: 'Paint fence', lane: 'todo' },
	{ id: 2, title: 'Mow lawn', lane: 'todo' },
	{ id: 3, title: 'Fix gate', lane: 'done' },
];

// Answered after the shell is sent, so the cards and their links arrive in a streamed arm.
async function loadCards(lane: string) {
	if (typeof window === 'undefined') await new Promise((done) => setTimeout(done, 300));
	return CARDS.filter((card) => card.lane === lane);
}

export default function Board({ url }: PageProps) @{
	const lane = computed(() => url.searchParams.get('lane') ?? 'todo');
	const cards = computed(async () => await loadCards(lane));

	<main>
		<nav>
			<Link href="/">Home</Link>
			<Link href="/board?lane=done">Done</Link>
		</nav>
		@try {
			<ul data-cards>
				@for (const card of cards; key card.id) {
					<li>
						<Link href={`/board?lane=${lane}&card=${card.id}`}>{card.title}</Link>
					</li>
				}
			</ul>
		} @pending {
			<p>Loading</p>
		} @catch (error) {
			<p>{error.message}</p>
		}
	</main>
}
