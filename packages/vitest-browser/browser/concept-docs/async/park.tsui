import { computed, state } from '@markless/core';
import { fetchStick } from './dog.ts';

export default function Park() @{
	let throws = state(1);
	const stick = computed(async () => fetchStick(throws));

	<section>
		@try {
			<p>Rex brought back {stick}</p>
		} @pending {
			<p>Rex is still running</p>
		}
		<button onClick={() => throws++}>
			Throw it again
		</button>
	</section>
}
