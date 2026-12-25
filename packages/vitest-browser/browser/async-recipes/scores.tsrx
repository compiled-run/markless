import { computed, state } from '@markless/core';
import { loadScores } from './scores.ts';
import { loading, track } from './track.ts';

export default function Scores() @{
	let tick = state(0);
	const scores = computed(async ({ signal }) => {
		tick;
		return track(loadScores(signal));
	});

	<section
		attach={() => {
			const timer = setInterval(() => {
				if (document.hidden || loading()) return;
				tick++;
			}, 5000);
			return () => clearInterval(timer);
		}}
	>
		@try {
			<p>
				Home {scores.home}, away {scores.away}
			</p>
		} @pending {
			<p>Finding the score</p>
		}
	</section>
}
