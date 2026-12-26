import { computed, state } from '@markless/core';
import {
	act, bars, look, moves, next, say, start,
} from './fight.ts';

export default function BossFight() @{
	let fight = state(start());
	const fled = computed(() => fight.fled);

	<section class="boss" style={look(fight)}
		data-turn={fight.turn}>
		@if (fled) {
			<p class="empty-field" />
		} @else {
			<p class="party">
				<i class="swordsman" />
				<i class="archer" />
				<i class="wizard" />
			</p>
		}

		<b>x{bars(fight)}</b>
		<output onAnimationEnd={() => next(fight)}>
			{say(fight)}
		</output>

		@for (const move of moves; key move) {
			<button onClick={() => act(fight, move)}>
				{move}
			</button>
		}
	</section>
}
