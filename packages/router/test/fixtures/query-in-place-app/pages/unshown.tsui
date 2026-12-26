import { computed, state } from '@markless/core';
import { loadTickets, type Ticket } from '../src/tickets.ts';

function CopyButton({ titles }: { readonly titles: string[] }) @{
	const first = computed(() => titles?.[0]);

	<div>
		<button type="button" data-read="prop" onClick={(event) => (event.currentTarget.value = titles.join())}>Copy</button>
		<button type="button" data-read="prop-computed" onClick={(event) => (event.currentTarget.value = first)}>First</button>
	</div>
}

export default function Unshown() @{
	let from = state(1);
	const tickets = computed(async () => await loadTickets('closed'));
	const count = computed(() => tickets.length);
	const titles = computed(() => tickets.map((ticket) => ticket.title));
	const joined = computed(() => titles.join('+'));
	const later = computed(() => tickets.filter((ticket) => ticket.id > from).length);
	const passed = computed(() => tickets.map((ticket) => ticket.title.toUpperCase()));
	const missing = computed(() => (tickets[9] as Ticket).title);

	<main>
		@try {
			<ul>
				@for (const ticket of tickets; key ticket.id) {
					<li><button type="button" data-read="row" onClick={(event) => (event.currentTarget.value = `${joined}/${ticket.id}`)}>{ticket.title}</button></li>
				}
			</ul>
		} @pending {
			<p>Loading</p>
		}
		<button type="button" data-read="count" onClick={(event) => (event.currentTarget.value = String(count))}>Count</button>
		<button type="button" data-read="chain" onClick={(event) => (event.currentTarget.value = joined)}>Chain</button>
		<button type="button" data-read="state" onClick={(event) => (event.currentTarget.value = String(later))}>Later than {from}</button>
		<button type="button" data-read="throws" onClick={(event) => (event.currentTarget.value = String(missing))}>Missing</button>
		<button type="button" data-from onClick={() => (from = 5)}>From five</button>
		<CopyButton titles={passed} />
	</main>
}
