import { openTerminals, type TerminalsSession, type TerminalsView } from './terminal-session.ts';

// The open thread's terminals, kept here because a shared() store cannot hold them.
let desk: TerminalsSession | undefined;

export function startTerminals(origin: string, threadId: string, onView: (view: TerminalsView) => void): () => void {
	const session = openTerminals(origin, threadId, onView);
	desk = session;
	return () => {
		session.stop();
		if (desk === session) desk = undefined;
	};
}

export function terminalDesk(): TerminalsSession | undefined {
	return desk;
}
