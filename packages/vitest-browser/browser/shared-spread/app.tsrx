import { computed } from '@markless/core';
import { trophies } from './trophies.tsrx';

export default function App() @{
	const newest = computed(() => [...trophies.won].slice(-1).join(''));
	const copied = computed(() => [...trophies.list].reverse().join(','));

	<section>
		<p data-newest>{newest}</p>
		<p data-copied>{copied}</p>
		<button type="button" data-award onClick={() => trophies.award('Silver')}>Award</button>
	</section>
}
