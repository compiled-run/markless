import { computed, state } from '@markless/core';
import {
	again, hp, kind, land, moves,
	next, play, say, start,
} from './rules.ts';

export default function Battle() @{
	let fight = state(start());
	const move = computed(() => fight.move);

	<section class="battle" style={hp(fight)}
		data-turn={fight.turn} data-foe={fight.reply}
		onAnimationEnd={() => land(fight)}>
		@switch (move) {
			@case 'fireball': { <i class="fire" /> }
			@case 'downpour': { <i class="rain" /> }
			@case 'pounce': { <i class="paw" /> }
			@default: { <i class="miss" /> }
		}

		<b class="foe">Sprig</b><b class="you">Pip</b>
		<output onAnimationEnd={() => next(fight)}>
			{say(fight)}
		</output>

		@for (const name of moves; key name) {
			<button
				data-kind={kind(name)}
				onClick={() => play(fight, name)}
			>
				{name}
			</button>
		}
		<button onClick={() => again(fight)}>
			Battle again
		</button>
	</section>
}
