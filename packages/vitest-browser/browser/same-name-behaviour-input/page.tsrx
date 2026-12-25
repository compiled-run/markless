import { computed, state } from '@markless/core';
import { Counted, Given, Listed, Loud, Opened, Renamed, Stored } from './pair.tsrx';

export default function Page() @{
	let word = state('tea');
	const late = computed(async () => 'late');
	<main>
		<button data-more="page" onClick={() => (word = 'milk')}>milk</button>
		<Counted word={word} id="counted" />
		<Loud word={word} id="loud" />
		<Stored id="stored" />
		<Given label={word} id="given" />
		<Renamed title={word} id="renamed" />
		<Opened word={word} id="opened" />
		<Listed words={['a', 'b']} id="listed" />
		@try {
			<Counted word={late} id="late" />
		} @pending {
			<p>wait</p>
		}
	</main>
}
