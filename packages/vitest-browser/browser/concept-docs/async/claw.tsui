import { computed, state } from '@markless/core';
import * as machine from './machine.ts';
import * as steer from './steer.ts';

export default function Claw() @{
	let aim = state(2);
	let turn = state(machine.start);

	const prize = computed(async () =>
		machine.grab(turn),
	);

	<section
		class="claw"
		style={machine.hold(turn)}
	>
		@try {
			<p class={prize.kind} style={prize.look}>
				{prize.screen}
				@for (const toy of prize.pile; key toy) {
					<i class="toy" style={toy} />
				}
			</p>
		} @catch (error, reset) {
			<p class="slipped">
				<span>{error.message}</span>
				<button onClick={reset}>
					Insert coin
				</button>
			</p>
		}

		<div
			class="glass"
			role="slider"
			tabindex="0"
			aria-label="Claw"
			aria-valuemin="0" aria-valuemax="4"
			aria-valuenow={aim}
			aria-valuetext={machine.toys[aim]?.name}
			style={'--aim:' + aim}
			onPointerDown={(event) =>
				(aim = steer.drag(event, aim))}
			onPointerMove={(event) =>
				(aim = steer.drag(event, aim))}
			onKeyDown={(event) =>
				(aim = steer.key(event, aim))}
		>
			<i class="hook" />
		</div>

		<button
			class="drop"
			onClick={() => (turn = machine.drop(aim))}
		>
			Drop
		</button>
	</section>
}
