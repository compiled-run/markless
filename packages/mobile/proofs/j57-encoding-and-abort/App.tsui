import { state } from '@markless/core';

function bytesOf(text: string): string {
	return Array.from(new TextEncoder().encode(text)).join(' ');
}

function decodeInTwoParts(): string {
	const decoder = new TextDecoder();
	const bytes = new TextEncoder().encode('price: 5€');
	return decoder.decode(bytes.subarray(0, 9), { stream: true }) + decoder.decode(bytes.subarray(9));
}

function abortWithReason(): string {
	const controller = new AbortController();
	let heard = 'nothing';
	controller.signal.addEventListener('abort', () => {
		heard = String(controller.signal.reason);
	});
	controller.abort('user left');
	return controller.signal.aborted ? heard : 'not aborted';
}

export default function App() @{
	let bytes = state('none');
	let decoded = state('none');
	let aborted = state('none');
	<main>
		<h1>Encoding and abort</h1>
		<p>Bytes: {bytes}</p>
		<p>Decoded: {decoded}</p>
		<p>Aborted: {aborted}</p>
		<button
			onClick={() => {
				bytes = bytesOf('é€');
				decoded = decodeInTwoParts();
				aborted = abortWithReason();
			}}
		>
			Run
		</button>
	</main>
}
