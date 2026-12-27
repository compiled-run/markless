import { state } from '@markless/core';

export default function VisibleBranch() @{
	let woken = state(0);

	<main>
		<i data-frog onVisible={() => (woken = woken + 1)}>frog</i>
		<output data-woken>{woken}</output>
		@if (woken > 0) {
			<b data-croak>Ribbit!</b>
		}
	</main>
}
