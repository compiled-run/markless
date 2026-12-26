import { shared, state } from '@markless/core';

type Lane = { readonly key: string; readonly label: string };
type Card = { readonly id: number; readonly lane: string; readonly text: string };

const board = shared(
	() => {
		const box = state({ lanes: [] as Lane[], cards: [] as Card[] });
		return {
			...box,
			load() {
				setTimeout(() => {
					box.lanes = [{ key: 'todo', label: 'To do' }, { key: 'done', label: 'Done' }];
					box.cards = [{ id: 1, lane: 'todo', text: 'Write' }, { id: 2, lane: 'done', text: 'Read' }, { id: 3, lane: 'todo', text: 'Test' }];
				}, 0);
			},
		};
	},
	{ scope: 'app' },
);

export default function BoardPage() @{
	const b = board();
	<main>
		<button id="load" onClick={() => b.load()}>load</button>
		<div class="lanes">
			@for (const lane of b.lanes; key lane.key) {
				<section data-lane={lane.key}>
					<h3>{lane.label}</h3>
					<ol>
						@for (const card of b.cards.filter((c) => c.lane === lane.key); key card.id) {
							<li><a href={`/card/${card.id}`}>{card.text}</a></li>
						}
					</ol>
				</section>
			}
		</div>
	</main>
}
