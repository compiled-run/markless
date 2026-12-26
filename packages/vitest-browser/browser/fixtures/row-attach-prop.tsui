import { state } from '@markless/core';
import { firstRows, record } from './row-attach-log.ts';

// A child's prop passed to its rows' attach, from a parent that passes a constant.
function Rows({ title }) @{
	let rows = state(firstRows());

	<section>
		<h1>{title}</h1>
		<ul>
			@for (const item of rows; key item.id) {
				<li onIdle={() => {}} attach={record(title, item.id)}>{item.text}</li>
			}
		</ul>
	</section>
}

export function App() @{
	<main>
		<Rows title="T" />
	</main>
}
