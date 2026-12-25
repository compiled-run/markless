import { computed, state } from '@markless/core';
import { Bar } from './bar.tsrx';
import { Opener } from './opener.tsrx';

export default function Page() @{
	let direct = state('direct');
	let bar = state('bar');
	const rows = state([{ id: 'row-a' }, { id: 'row-b' }]);
	let lateId = state('late');
	const late = computed(async () => ({ rows: ['a', 'b'] }));
	<main>
		<Opener list={{ rows: ['a', 'b'] }} id={direct} />
		<Bar list={{ rows: ['a', 'b'] }} id={bar} />
		<div>@for (const row of rows; key row.id) {
			<Bar list={{ rows: ['a', 'b'] }} id={row.id} />
		}</div>
		@try {
			<Bar list={late} id={lateId} />
		} @pending {
			<p>wait</p>
		}
	</main>
}
