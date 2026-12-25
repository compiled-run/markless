import { state } from '@markless/core';
import { ChildList } from './child-list.tsrx';

export function ArmPage() @{
	let count = state(901);
	let open = state(false);
	<main>
		<h1>{count === 1 ? 'one product' : 'many products'}</h1>
		<button data-open onClick={() => (open = true)}>open</button>
		@if (open) {
			<ChildList />
		}
	</main>
}
