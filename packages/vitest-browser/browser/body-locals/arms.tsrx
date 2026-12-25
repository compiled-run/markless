import { state } from '@markless/core';

export default function Panel() @{
	let people = state([{ id: 1, name: 'Ann', open: false }]);
	let shown = state(true);
	let count = state(1);
	<main>
		<button type="button" data-flip onClick={() => { people = people.map((person) => ({ ...person, open: !person.open })); }}>Flip</button>
		<button type="button" data-more onClick={() => { count++; }}>More</button>
		<button type="button" data-toggle onClick={() => { shown = !shown; }}>Toggle</button>
		@if (shown) {
			const opened = people[0].open;
			const { name, open } = people[0];
			let first = people[0].id;
			const total = count;
			const many = total > 1;
			const word = (value: boolean) => (value ? 'yes' : 'no');
			<section title={opened ? 'open' : 'shut'}>
				<b>{String(opened)}</b>
				<b>{name + '!'}</b>
				<b>{word(open)}</b>
				<b>{String(first)}</b>
				<b>{'n' + total}</b>
				@if (many) { <b>many</b> } @else { <b>one</b> }
				@if (word(open) === 'yes') { <b>open</b> }
			</section>
		}
	</main>
}
