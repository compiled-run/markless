import { state } from '@markless/core';
import { bar, Box, Entry } from './family.tsrx';

function Tool() @{
	const outer = bar();
	<i data-tool>{outer.mounted === true ? 'in a bar' : 'alone'}</i>
}

export default function FamilyRowsPage() @{
	let names = state<string[]>([]);
	<div>
		<button data-add onClick={() => (names = ['a', 'b'])}>add</button>
		<ul>
			@for (const name of names; key name) {
				<li data-row={name}><Box><Entry value={name} /><Tool /></Box></li>
			}
		</ul>
	</div>
}
