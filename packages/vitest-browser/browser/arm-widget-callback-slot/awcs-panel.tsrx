import { state } from '@markless/core';
import Chip from './awcs-chip.tsrx';

export function Plain() @{
	<p>plain</p>
}

export default function Panel() @{
	let isOpen = state(false);
	let pressed = state(0);

	<section>
		<button type="button" data-open onClick={() => { isOpen = !isOpen; pressed++; }}>Open</button>
		<output data-pressed>{pressed}</output>
		<Plain />
		@if (isOpen) {
			<Chip />
		}
	</section>
}
