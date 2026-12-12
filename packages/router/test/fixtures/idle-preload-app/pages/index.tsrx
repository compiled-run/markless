import { state } from '@markless/core';
import { greeting } from '../src/greeting.ts';

export default function Page() @{
	let message = state('not pressed');
	let count = state(0);

	<main>
		<button
			data-press
			onClick={() => {
				count++;
				message = greeting(count);
			}}
		>
			{'Press'}
		</button>
		<p data-message>{message}</p>
	</main>;
}
