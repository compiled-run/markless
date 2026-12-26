import { computed, state } from '@markless/core';
import { answer, say } from './base.ts';

export default function Walkie() @{
	let sent = state(0);

	const reply = computed(async () =>
		answer(sent),
	);

	const message = computed(() => say(sent));

	<section class="walkie">
		<p class="you-say">{message}</p>

		@try {
			<p
				class="base-says"
				style={'--face: ' + reply.face}
			>
				{reply.words}
			</p>
		} @pending {
			<p class="base-says">Kssh…</p>
		}

		<button
			class="talk"
			aria-label="Hold to talk"
			onClick={() => sent++}
		>
			Talk
		</button>
	</section>
}
