import { computed, state } from '@markless/core';
import { Building } from './building.tsrx';
import { Library, OpenLibrary, PairLibrary, RowsLibrary } from './library.tsrx';

const fixed = ['atlas', 'novel'];

export default function Page() @{
	let taken = state('none');
	let opened = state('opened');
	let live = state(['poems']);
	const rows = state([{ id: 'row-a', books: ['red'] }, { id: 'row-b', books: ['blue', 'green'] }]);
	const late = computed(async () => ['late']);
	<main>
		<button data-add="" onClick={() => { live = ['essays', ...live]; }}>add</button>
		<Library books={fixed} name="fixed" />
		<Library books={live} name="live" />
		<OpenLibrary books={live} name={opened} />
		<RowsLibrary books={live} name="rows" />
		<Building books={live} name="building" />
		<PairLibrary name="pair" onTake={(book) => { taken = book; }} />
		<output data-picked="pair-taken">{taken}</output>
		<ul>
			@for (const row of rows; key row.id) {
				<li><Library books={row.books} name={row.id} /></li>
			}
		</ul>
		@try {
			<Library books={late} name="late" />
		} @pending {
			<p>wait</p>
		}
	</main>
}
