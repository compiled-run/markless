import { state } from '@markless/core';

export default function App() @{
	let status = state('idle');
	<main>
		<h1>Bytes</h1>
		<p>Status: {status}</p>
		<button
			onClick={async () => {
				status = 'loading';
				const response = await fetch('http://127.0.0.1:28761/j68/echo', {
					method: 'POST',
					headers: { 'content-type': 'text/plain' },
					body: new TextEncoder().encode('hello bytes'),
				});
				const text = new TextDecoder().decode(await response.arrayBuffer());
				const type = new Map(response.headers).get('content-type');
				status = `${response.status} ${text} | ${type}`;
			}}
		>
			Send
		</button>
	</main>
}
