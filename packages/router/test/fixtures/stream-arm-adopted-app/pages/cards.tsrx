import { state } from '@markless/core';
import { Card } from '../lib/cards.tsrx';

export default function Cards() @{
	let taps = state(0);

	<main>
		<button class="tap" onClick={() => taps++}>{taps}</button>
		<Card name="slow" />
		<Card name="fast" />
	</main>
}
