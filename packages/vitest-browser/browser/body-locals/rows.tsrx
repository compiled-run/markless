import { state } from '@markless/core';

export default function People() @{
	let people = state<Array<{ id: number; name: string; open: boolean; size?: string }>>([
		{ id: 1, name: 'Ann', open: false },
		{ id: 2, name: 'Bo', open: true, size: 'l' },
	]);
	let all = state(true);
	let said = state('-');
	<main>
		<button type="button" data-flip onClick={() => { people = people.map((person) => ({ ...person, open: !person.open })); }}>Flip</button>
		<button type="button" data-all onClick={() => { all = !all; }}>All</button>
		<ul>
			@for (const person of people; key person.id) {
				const { open, name: called } = person;
				const { size = 'm', ...rest } = person;
				let label = called + '!';
				const shown = all;
				const word = (value: boolean) => (value ? 'yes' : 'no');
				<li title={word(open)} class={shown ? 'on' : 'off'}>
					<button type="button" data-say onClick={() => { said = label + word(open) + String(shown); }}>say</button>
					<b>{label}</b>
					<b>{word(open)}</b>
					<b>{String(open)}</b>
					<b>{size.toUpperCase()}</b>
					<b>{String(rest.id)}</b>
					<b>{word(shown)}</b>
					@if (open) { <b>open</b> }
					@if (word(open) === 'no') { <b>shut</b> }
				</li>
			}
		</ul>
		<p>{said}</p>
	</main>
}
