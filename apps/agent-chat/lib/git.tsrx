// Git for the open thread: the branch it works on, the action its folder is ready for, and the thread details card that shows them.
import { shared, state, storage } from '@markless/core';
import { toaster } from '@markless/ui';
import { withClosed } from './details-card.ts';
import { withGit, startGit } from './git-desk.ts';
import type { NewPlace } from './new-place.ts';
import { type GitView, NO_GIT } from './git-session.ts';
import { pickedFor } from './picked-comparison.ts';

export const git = shared(
	() => {
		let closedCards = storage('details-closed', '');
		const toasts = toaster.state();
		const box = state({ view: NO_GIT as GitView, over: 'closed' });

		return {
			...box,
			closedCards,

			/** The folder of a thread that is not sent yet; `onPick` keeps what is picked for it. */
			watchNew(origin: string, projectId: string, picked: NewPlace | null, onPick: (place: NewPlace) => void) {
				box.view = NO_GIT;
				box.over = 'closed';
				return startGit({
					origin,
					subject: { kind: 'new', projectId, picked, onPick },
					baseRef: '',
					hideWhitespace: false,
					onView: (view) => {
						box.view = view;
					},
					onProblem: (problem) => {
						toasts.queue = toaster.say(toasts.queue, problem.title, { id: 'git', tone: 'error', description: problem.note, duration: Infinity });
					},
				});
			},

			watch(origin: string, threadId: string, hideWhitespace: boolean) {
				box.view = NO_GIT;
				box.over = 'closed';
				return startGit({
					origin,
					subject: { kind: 'thread', threadId },
					baseRef: pickedFor(threadId).baseRef,
					hideWhitespace,
					onView: (view) => {
						box.view = view;
					},
					onProblem: (problem) => {
						toasts.queue = toaster.say(toasts.queue, problem.title, { id: 'git', tone: 'error', description: problem.note, duration: Infinity });
					},
				});
			},

			/** Beside the conversation the choice is remembered; over it, it is only for now. */
			toggleCard(threadId: string, isBeside: boolean, isShown: boolean) {
				if (isBeside) closedCards = withClosed(closedCards, threadId, isShown);
				else box.over = box.over === 'open' ? 'closed' : 'open';
			},
			putCardAway() {
				box.over = 'closed';
			},

			quick() {
				withGit((session) => session.quick());
			},
			pick(item: string) {
				withGit((session) => session.pick(item));
			},
			askNothing() {
				withGit((session) => session.askNothing());
			},
			toggleFile(path: string) {
				withGit((session) => session.toggleFile(path));
			},
			toggleAllFiles() {
				withGit((session) => session.toggleAllFiles());
			},
			readFilesAgain() {
				withGit((session) => session.readFilesAgain());
			},
			commit(message: string, onNewBranch: boolean) {
				withGit((session) => session.commit(message, onNewBranch));
			},
			continueOnDefault(onNewBranch: boolean) {
				withGit((session) => session.continueOnDefault(onNewBranch));
			},
			cancel() {
				withGit((session) => session.cancel());
			},
			initialize() {
				withGit((session) => session.initialize());
			},
			refresh() {
				withGit((session) => session.refresh());
			},
			menu(isOpen: boolean) {
				withGit((session) => session.menu(isOpen));
			},
			openBranches() {
				withGit((session) => session.openBranches());
			},
			searchBranches(typed: string) {
				withGit((session) => session.searchBranches(typed));
			},
			moreBranches() {
				withGit((session) => session.moreBranches());
			},
			pickBranch(name: string) {
				withGit((session) => session.pickBranch(name));
			},
			pickWorkspace(kind: 'local' | 'worktree' | 'previous') {
				withGit((session) => session.pickWorkspace(kind));
			},
			startFromRemote(isRemote: boolean) {
				withGit((session) => session.startFromRemote(isRemote));
			},
			compareWith(baseRef: string, hideWhitespace: boolean) {
				withGit((session) => session.compareWith(baseRef, hideWhitespace));
			},
		};
	},
	{ scope: 'app' },
);
