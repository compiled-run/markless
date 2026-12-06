import { element } from '@markless/core';
import { navigate } from '@markless/router';
import { agentChat } from '../lib/agent-chat.tsrx';

export default function Pair() @{
	const chat = agentChat();
	const token = element<HTMLInputElement>();

	<main>
		<h1>Pair with a T3 Code server</h1>
		<p>Paste the one-time pairing token the server printed when it started.</p>
		<form
			onSubmit={async (event) => {
				event.preventDefault();
				await chat.pair(token?.value ?? '');
				if (chat.pairing === 'paired') navigate('/');
			}}
		>
			<label for={token}>Pairing token</label>
			<input el={token} name="token" autocomplete="off" required />
			<button type="submit" disabled={chat.pairing === 'pairing'}>Pair</button>
		</form>
		<p data-pairing={chat.pairing}>Pairing: {chat.pairing}</p>
		@if (chat.pairingError) {
			<p role="alert">{chat.pairingError}</p>
		}
	</main>
}
