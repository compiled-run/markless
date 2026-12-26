import { state } from '@markless/core';
import { closeSocket, connect, sendJson } from '../lib/socket.ts';

export default function App() @{
	let status = state('idle');
	let address = state('none');
	let last = state('none');
	let received = state(0);
	let ordered = state('yes');
	let errors = state(0);
	let refused = state('not tried');
	let stream = state('');
	<main>
		<h1>Socket</h1>
		<p>Status: {status}</p>
		<p>URL: {address}</p>
		<p>Last: {last}</p>
		<p>Received: {received}</p>
		<p>In order: {ordered}</p>
		<p>Errors: {errors}</p>
		<p>Refused: {refused}</p>
		<button
			onClick={() => {
				const opened = connect('ws://127.0.0.1:28761/j65?room=a');
				address = opened.url;
				status = `connecting ${opened.readyState}`;
				opened.onopen = () => {
					status = `open ${opened.protocol} ${opened.readyState}`;
				};
				opened.addEventListener('message', (event: MessageEvent<string>) => {
					const message = JSON.parse(event.data) as { type: string; text?: string; seq?: number };
					if (message.type === 'echo') {
						last = `${message.text} from ${event.origin}`;
						return;
					}
					received++;
					if (message.seq !== received) ordered = 'no';
					stream = `${stream}${message.seq} `;
				});
				opened.onerror = () => {
					errors++;
				};
				opened.onclose = (event) => {
					status = `closed ${event.code} ${event.reason} ${event.wasClean ? 'clean' : 'not clean'} ${opened.readyState}`;
				};
			}}
		>
			Connect
		</button>
		<button onClick={() => sendJson({ type: 'echo', text: 'hello' })}>Send hello</button>
		<button onClick={() => sendJson({ type: 'push', count: 500 })}>Push 500</button>
		<button onClick={() => closeSocket(4000, 'done')}>Close</button>
		<button
			onClick={() => {
				const turnedAway = new WebSocket('ws://127.0.0.1:28761/j65-refused');
				turnedAway.onerror = () => {
					refused = 'error';
				};
				turnedAway.onclose = (event) => {
					refused = `${refused} then closed ${event.code} ${event.wasClean ? 'clean' : 'not clean'}`;
				};
			}}
		>
			Refused
		</button>
		<p>Stream: {stream}</p>
	</main>
}
