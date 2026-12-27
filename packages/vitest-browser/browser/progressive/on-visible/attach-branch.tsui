import { state } from '@markless/core';

export default function AttachBranch() @{
	let woken = state(0);

	<main>
		<i data-frog attach={() => { woken = woken + 1; }}>frog</i>
		<output data-woken>{woken}</output>
		@if (woken > 0) {
			<b data-croak>Ribbit!</b>
		}
	</main>
}
