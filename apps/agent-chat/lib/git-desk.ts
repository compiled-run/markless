import { type GitSession, type GitSubject, type GitView, openGit, type Problem } from './git-session.ts';
import { type NewPlaceView, NO_PLACE } from './new-place.ts';

// The git session of the open thread, or of the one being written, kept here because a shared() store cannot hold one.
let desk: { readonly session: Promise<GitSession>; readonly projectId: string } | undefined;

export interface GitStart {
	readonly origin: string;
	readonly subject: GitSubject;
	readonly baseRef: string;
	readonly hideWhitespace: boolean;
	readonly onView: (view: GitView) => void;
	readonly onProblem: (problem: Problem) => void;
}

export function startGit(start: GitStart): () => void {
	let isOpen = true;
	const session = openGit(
		start.origin,
		start.subject,
		start,
		(view) => {
			if (isOpen) start.onView(view);
		},
		start.onProblem,
	);
	desk = { session, projectId: start.subject.kind === 'new' ? start.subject.projectId : '' };
	return () => {
		isOpen = false;
		if (desk?.session === session) desk = undefined;
		void session.then((open) => open.close());
	};
}

export function withGit(use: (session: GitSession) => unknown): void {
	void desk?.session.then(use);
}

/** Where a new thread of this project goes, once its folder has answered. */
export async function newThreadPlace(projectId: string): Promise<NewPlaceView> {
	const open = desk;
	return open?.projectId === projectId ? (await open.session).settledStart() : NO_PLACE;
}
