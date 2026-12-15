import { state } from '@markless/core';
import CardButton from '../src/card-button.tsrx';

export default function Home() @{
	let count = state(0);
	<main data-page="home">
		<title>Home</title>
		<output data-count>{count}</output>
		<button type="button" data-increment onClick={() => count++}>Increment</button>
		<CardButton />
		<a href="/other">Other</a>
	</main>
}
