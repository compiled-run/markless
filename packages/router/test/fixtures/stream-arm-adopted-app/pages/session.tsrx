import { state } from '@markless/core';
import { Body, Header } from '../lib/session.tsrx';

export default function Session() @{
	let taps = state(0);

	<main>
		<button class="tap" onClick={() => taps++}>{taps}</button>
		<Header at="top" />
		<Body />
		<Header at="foot" />
	</main>
}
