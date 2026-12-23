import { state } from '@markless/core';
import { ChildList } from './child-list.tsrx';

export function Page() @{
	let count = state(901);
	<main>
		<h1>{count === 1 ? 'one product' : 'many products'}</h1>
		<ChildList />
	</main>
}
