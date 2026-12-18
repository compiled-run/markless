import { state } from '@markless/core';
import CardTitle, { cardLabel } from '../src/card-text.tsrx';

export default function Static() @{
	let text = state('original');
	<main data-page="static">
		<title>Static</title>
		<CardTitle name="tools" />
		<button type="button" data-label onClick={() => (text = cardLabel('tools'))}>Label</button>
		<output data-text>{text}</output>
	</main>
}
