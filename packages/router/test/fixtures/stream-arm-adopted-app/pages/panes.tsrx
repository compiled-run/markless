import { state } from '@markless/core';
import { Pane } from '../lib/session.tsrx';

export default function Panes() @{
	let taps = state(0);

	<main>
		<button class="tap" onClick={() => taps++}>{taps}</button>
		<Pane />
		<Pane />
	</main>
}
