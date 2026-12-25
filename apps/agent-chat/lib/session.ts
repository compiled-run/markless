// Whether the T3 server knows this browser, asked before the shell can say anything. After T3 Code's environments/primary/auth.ts (MIT).

export type SessionState = 'paired' | 'unpaired' | 'unreachable';

const GIVES_UP_AFTER = 4000;
const PAUSE = 500;
const isPassing = (status: number) => status === 502 || status === 503 || status === 504;

/** Tries again for a while: a server that is starting answers in a moment. */
export async function readSession(origin: string, givesUpAfter = GIVES_UP_AFTER): Promise<SessionState> {
	const end = Date.now() + givesUpAfter;
	for (;;) {
		try {
			const answer = await fetch(`${origin}/api/auth/session`, { credentials: 'include', signal: AbortSignal.timeout(givesUpAfter) });
			if (answer.ok) return ((await answer.json()) as { readonly authenticated?: boolean }).authenticated === true ? 'paired' : 'unpaired';
			if (!isPassing(answer.status)) return 'unreachable';
		} catch {
			// No answer; asked again below.
		}
		if (Date.now() + PAUSE >= end) return 'unreachable';
		await new Promise((resolve) => setTimeout(resolve, PAUSE));
	}
}

/** Takes the token of a pairing link out of the address, so it stays in no history. */
export function takeLinkToken(): string {
	const token = linkToken(location.hash);
	if (token !== '') history.replaceState(history.state, '', location.pathname);
	return token;
}

/** The token of a pairing link, `/pair#token=...`; '' for none. */
export function linkToken(hash: string): string {
	return new URLSearchParams(hash.replace(/^#/, '')).get('token')?.trim() ?? '';
}
