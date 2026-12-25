import { element } from '@markless/core';
import type { PageProps } from '@markless/router';
import { agentChat } from '../lib/agent-chat.tsrx';
import { takeLinkToken } from '../lib/session.ts';

// T3's pairing card (PairingRouteSurface.tsx), with agent-chat's own name in place of T3's wordmark.
export default function Pair({ url }: PageProps) @{
	const chat = agentChat();
	const token = element<HTMLInputElement>();

	<main attach={() => void chat.pair(url.origin, takeLinkToken())} class="flex min-h-svh items-center justify-center bg-background p-4">
		<div class="w-full max-w-[36rem] rounded-2xl border border-border bg-card p-6 shadow-xl">
			<p class="text-sm font-medium tracking-tight text-foreground">agent-chat</p>
			<h1 class="mt-6 text-lg font-semibold text-foreground">Pair with this environment</h1>
			<p class="mt-1 text-sm text-muted-foreground">Enter a pairing token to start a session with this environment.</p>
			<form
				class="mt-6"
				onSubmit={async (event) => {
					event.preventDefault();
					await chat.pair(url.origin, token?.value ?? '');
				}}
			>
				<label for={token} class="text-sm font-medium text-foreground">Pairing token</label>
				<input
					el={token}
					name="token"
					autocomplete="off"
					required
					placeholder="Paste a one-time token or pairing secret"
					class="mt-1.5 h-9 w-full rounded-lg border border-input bg-card px-3 text-base outline-none placeholder:text-muted-foreground focus-visible:ring-2 focus-visible:ring-ring sm:h-8 sm:text-sm"
				/>
				<button
					type="submit"
					disabled={chat.pairing === 'pairing'}
					class="mt-4 inline-flex h-9 cursor-pointer items-center rounded-(--control-radius) bg-primary px-3 text-sm font-medium text-white disabled:opacity-64 sm:h-8"
				>{chat.pairing === 'pairing' ? 'Pairing...' : 'Pair'}</button>
			</form>
			<p data-pairing={chat.pairing} class="sr-only">Pairing: {chat.pairing}</p>
			@if (chat.pairingError) {
				<p role="alert" class="mt-3 text-sm text-red-700">{chat.pairingError}</p>
			}
			<p class="mt-6 rounded-lg border border-border bg-muted p-3 text-xs text-muted-foreground">
				agent-chat is an unofficial client based on the T3 Code source code. It is not affiliated with or endorsed by T3 Tools Inc.
			</p>
		</div>
	</main>
}
