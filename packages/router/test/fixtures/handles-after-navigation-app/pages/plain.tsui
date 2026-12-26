import { state } from '@markless/core';
import { navigate } from '@markless/router';

export default function Plain() @{
	let count = state(0);

	async function bump() {
		count += 1;
		await navigate('/plain', { scroll: false });
	}

	<main>
		<p data-count>{count}</p>
		<button type="button" data-bump onClick={bump}>bump</button>
	</main>
}
