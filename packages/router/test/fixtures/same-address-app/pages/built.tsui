import { state } from '@markless/core';
import { Link } from '@markless/router';
import { serve } from '../src/served.ts';

export default function Built() @{
	const n = serve('built');
	let taps = state(0);

	<main data-page="built">
		<p data-served>{n}</p>
		<Link href="/built" data-link>Again</Link>
		<Link href="/other" data-other>Other</Link>
		<button type="button" data-tap onClick={() => taps++}>{`taps ${taps}`}</button>
		<div style="height: 3000px"></div>
	</main>
}
