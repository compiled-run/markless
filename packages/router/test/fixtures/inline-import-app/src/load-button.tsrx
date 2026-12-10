import { state } from '@markless/core';

export default function LoadButton() @{
	let text = state('original');
	<p>
		<button
			type="button"
			data-load
			onClick={async () => {
				text = (await import('./card-text.tsrx')).cardText();
			}}
		>Load</button>
		<output data-text>{text}</output>
	</p>
}
