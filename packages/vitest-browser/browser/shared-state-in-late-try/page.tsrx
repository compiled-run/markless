import { computed, state } from '@markless/core';
import { Box } from './box.tsrx';

export default function Page() @{
	const late = computed(async () => 'late');
	const rows = state([{ id: 'row-a' }, { id: 'row-b' }]);
	<main>
		@try {
			<div>
				<i>{late}</i>
				<Box name="late" />
				<ul>@for (const row of rows; key row.id) { <li><Box name={row.id} /></li> }</ul>
			</div>
		} @pending { <p>wait</p> }
		<Inside />
	</main>
}

function Inside() @{
	const late = computed(async () => 'inside');
	<div>@try { <div><i>{late}</i><Box name="inside" /></div> } @pending { <p>wait</p> }</div>
}
