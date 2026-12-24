import { state } from '@markless/core';
import { Loaded } from '../lib/session.tsrx';

export default function LoadedPage() @{
	let taps = state(0);

	<main>
		<button class="tap" onClick={() => taps++}>{taps}</button>
		<Loaded />
		<Loaded />
	</main>
}
