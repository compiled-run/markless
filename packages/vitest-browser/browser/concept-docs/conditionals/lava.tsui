import { state } from '@markless/core';

export default function Lava() @{
	let alive = state(true);

	<section>
		@if (alive) {
			<p>Level 1</p>
		} @else {
			<p>Game over</p>
		}
		<button onClick={() => (alive = false)}>
			Touch the lava
		</button>
	</section>
}
