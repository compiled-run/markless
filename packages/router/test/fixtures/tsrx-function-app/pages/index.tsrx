import { state } from '@markless/core';

export default function Home() @{
	let text = state('original');
	<main data-page="home">
		<title>Home</title>
		<button
			type="button"
			data-load
			onClick={async () => {
				const card = await import('../src/card-text.tsrx');
				text = card.cardText();
			}}
		>Load</button>
		<output data-text>{text}</output>
	</main>
}
