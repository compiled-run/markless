import { state } from '@markless/core';
import { Sheet } from './sheet.tsrx';

export default function Shown() @{
	let shown = state(false);
	<main>
		<button data-show onClick={() => (shown = !shown)}>show</button>
		@if (shown) { <div><Sheet name="only" /></div> }
	</main>
}
