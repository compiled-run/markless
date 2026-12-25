import { computed, state } from '@markless/core';
import { Settings } from './settings.tsrx';

export default function Page() @{
	let first = state('first');
	let second = state('second');
	const late = computed(async () => 'late');
	<main>
		<Settings name={first} />
		<Settings name={second} />
		@try {
			<Settings name={late} />
		} @pending {
			<p>wait</p>
		}
	</main>
}
