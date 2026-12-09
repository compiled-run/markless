import { state } from '@markless/core';

const server = 'http://127.0.0.1:28761/j71';

export default function App() @{
	let session = state('none');
	let fetched = state('not asked');
	let omitted = state('not asked');
	let socket = state('not asked');
	<main>
		<h1>Cookies</h1>
		<p>Session: {session}</p>
		<p>Fetch: {fetched}</p>
		<p>Without cookies: {omitted}</p>
		<p>Socket: {socket}</p>
		<button
			onClick={async () => {
				session = await (await fetch(`${server}/login`, { credentials: 'include' })).text();
			}}
		>
			Sign in
		</button>
		<button
			onClick={async () => {
				fetched = await (await fetch(`${server}/me`, { credentials: 'include' })).text();
			}}
		>
			Who am I
		</button>
		<button
			onClick={async () => {
				omitted = await (await fetch(`${server}/me`, { credentials: 'omit' })).text();
			}}
		>
			Ask without cookies
		</button>
		<button
			onClick={() => {
				const opened = new WebSocket('ws://127.0.0.1:28761/j71');
				opened.onopen = () => opened.send(JSON.stringify({ type: 'cookie' }));
				opened.onmessage = (event: MessageEvent<string>) => {
					socket = (JSON.parse(event.data) as { cookie: string }).cookie;
					opened.close();
				};
			}}
		>
			Ask the socket
		</button>
		<button
			onClick={async () => {
				session = await (await fetch(`${server}/logout`, { credentials: 'include' })).text();
			}}
		>
			Sign out
		</button>
	</main>
}
