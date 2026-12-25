import { type GitSession, type GitView, openGit, type Problem } from './git-session.ts';

// The open thread's git session, kept here because a shared() store cannot hold one.
let desk: { readonly threadId: string; readonly session: Promise<GitSession> } | undefined;

export interface GitStart {
	readonly origin: string;
	readonly threadId: string;
	readonly baseRef: string;
	readonly hideWhitespace: boolean;
	readonly onView: (view: GitView) => void;
	readonly onProblem: (problem: Problem) => void;
}

export function startGit(start: GitStart): () => void {
	let isOpen = true;
	const session = openGit(
		start.origin,
		start.threadId,
		start,
		(view) => {
			if (isOpen) start.onView(view);
		},
		start.onProblem,
	);
	desk = { threadId: start.threadId, session };
	return () => {
		isOpen = false;
		if (desk?.session === session) desk = undefined;
		void session.then((open) => open.close());
	};
}

export function withGit(use: (session: GitSession) => unknown): void {
	void desk?.session.then(use);
}
