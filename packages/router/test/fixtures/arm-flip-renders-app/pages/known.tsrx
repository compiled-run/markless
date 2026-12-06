import { state } from '@markless/core';
import Badge from '../components/badge.tsrx';
import { ownerRendered } from '../owner-renders.ts';

export default function Known() @{
	const rendered = ownerRendered();
	const path = '/known';
	let hidden = state(false);
	<main data-rendered={rendered}>
		<button data-flip onClick={() => (hidden = !hidden)}>flip</button>
		@if (!hidden) { <div data-arm><Badge path={path} />shown</div> }
		<ul>
			<li><Badge path={path} /></li>
		</ul>
	</main>
}
