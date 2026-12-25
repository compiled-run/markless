import { agentChat } from '../lib/agent-chat.tsrx';

// A worktree setup that stopped, tried again.
export default function RetrySetup({ of }: { readonly of: string }) @{
	const chat = agentChat();

	<button type="button" onClick={() => chat.retrySetup(of)} class="retry-setup">
		<svg class="size-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 12a9 9 0 1 0 9-9 9.75 9.75 0 0 0-6.74 2.74L3 8M3 3v5h5" /></svg>
		Retry
	</button>
}
