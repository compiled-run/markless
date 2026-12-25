// The Changes panel beside a thread: which comparison it shows, how, and the comments waiting to be sent.
import { computed, shared, state, storage } from '@markless/core';
import { type DiffPanelView, diffSettings, NO_DIFF, openSession, startSession } from './diff-session.ts';
import type { LineComment } from './line-comments.ts';
import type { ReviewCommit, ReviewScope } from './review.ts';
import { panelToggled } from './focus.ts';
import { withGit } from './git-desk.ts';
import { type BaseRef, findBaseRefs } from './base-refs.ts';
import { kept, NO_COMMENTS } from './kept.ts';
import { pickedFor, savePick } from './picked-comparison.ts';

export const diffPanel = shared(
	() => {
		let panel = storage('changes-panel', 'closed');
		let layout = storage('changes-layout', 'stacked');
		let wrap = storage('changes-wrap', 'on');
		let whitespace = storage('changes-whitespace', 'hidden');
		let tests = storage('changes-tests', 'shown');
		let files = storage('settings-diff-files', 'collapsed');
		// The panel's own button changes it for this visit; the setting is where a visit starts.
		let whitespaceNow = state('');
		const shownWhitespace = computed(() => whitespaceNow || whitespace);
		let fileList = storage('changes-files', 'closed');
		let panelWidth = storage('changes-width', '');
		let filesWidth = storage('changes-files-width', '');
		const box = state({
			threadId: '',
			origin: '',
			scopes: {} as Readonly<Record<string, ReviewScope>>,
			baseRefs: {} as Readonly<Record<string, string>>,
			view: NO_DIFF as DiffPanelView,
			commits: [] as readonly ReviewCommit[],
			commitsNote: 'Loading commits...',
			refs: [] as readonly BaseRef[],
			refsNote: '',
			comments: {} as Readonly<Record<string, readonly LineComment[]>>,
		});

		// Each method spells out its own work: one that calls a function declared here is refused in other files (MARKLESS_SHARED_METHOD_CROSS_MODULE).
		return {
			...box,
			panel,
			layout,
			wrap,
			whitespace: shownWhitespace,
			whitespaceSetting: whitespace,
			files,
			tests,
			fileList,
			panelWidth,
			filesWidth,

			toggle() {
				panel = panel === 'open' ? 'closed' : 'open';
				panelToggled(panel === 'open');
			},

			/** Draws the open thread's changes in the panel's element until it leaves. */
			show(node: HTMLElement, origin: string, threadId: string) {
				box.origin = origin;
				if (threadId !== box.threadId) {
					box.threadId = threadId;
					box.view = NO_DIFF;
					box.commits = [];
				}
				const picked = pickedFor(threadId);
				box.scopes = { ...box.scopes, [threadId]: picked.scope };
				box.baseRefs = { ...box.baseRefs, [threadId]: picked.baseRef };
				return startSession(node, {
					origin,
					threadId,
					scope: picked.scope,
					baseRef: picked.baseRef,
					settings: diffSettings(layout, wrap, shownWhitespace, tests, files),
					comments: kept(box.comments, threadId, NO_COMMENTS),
					onView: (view) => {
						box.view = view;
					},
					onComments: (comments) => {
						box.comments = { ...box.comments, [threadId]: comments };
						openSession(threadId)?.comments(comments);
					},
				});
			},

			pickScope(scope: ReviewScope) {
				// Picking the commit on screen again goes back to all changes, as in T3.
				const isSame = scope.startsWith('commit:') && scope === kept(box.scopes, box.threadId, 'branch');
				const next = isSame ? 'branch' : scope;
				box.scopes = { ...box.scopes, [box.threadId]: next };
				const baseRef = kept(box.baseRefs, box.threadId, '');
				savePick(box.threadId, next, baseRef);
				openSession(box.threadId)?.compare(next, baseRef);
			},

			pickBase(ref: string) {
				box.scopes = { ...box.scopes, [box.threadId]: 'branch' };
				box.baseRefs = { ...box.baseRefs, [box.threadId]: ref };
				savePick(box.threadId, 'branch', ref);
				openSession(box.threadId)?.compare('branch', ref);
				withGit((session) => session.compareWith(ref, shownWhitespace === 'hidden'));
			},

			async listCommits() {
				const session = openSession(box.threadId);
				if (!session) return;
				const { commits, note } = await session.commits();
				box.commits = commits;
				box.commitsNote = note;
			},

			async searchRefs(query: string) {
				const { refs, note } = await findBaseRefs(box.origin, box.threadId, query, box.view.head);
				box.refs = refs;
				box.refsNote = note;
			},

			setLayout(next: string) {
				layout = next;
				openSession(box.threadId)?.settings(diffSettings(layout, wrap, shownWhitespace, tests, files));
			},
			toggleWrap() {
				wrap = wrap === 'on' ? 'off' : 'on';
				openSession(box.threadId)?.settings(diffSettings(layout, wrap, shownWhitespace, tests, files));
			},
			toggleWhitespace() {
				const next = shownWhitespace === 'hidden' ? 'shown' : 'hidden';
				whitespaceNow = next;
				openSession(box.threadId)?.settings(diffSettings(layout, wrap, next, tests, files));
				const baseRef = kept(box.baseRefs, box.threadId, '');
				withGit((session) => session.compareWith(baseRef, next === 'hidden'));
			},
			setWhitespace(next: string) {
				whitespace = next;
				const now = whitespaceNow || next;
				openSession(box.threadId)?.settings(diffSettings(layout, wrap, now, tests, files));
				const baseRef = kept(box.baseRefs, box.threadId, '');
				withGit((session) => session.compareWith(baseRef, now === 'hidden'));
			},
			setFiles(next: string) {
				files = next;
				openSession(box.threadId)?.settings(diffSettings(layout, wrap, shownWhitespace, tests, files));
			},
			toggleTests() {
				tests = tests === 'hidden' ? 'shown' : 'hidden';
				openSession(box.threadId)?.settings(diffSettings(layout, wrap, shownWhitespace, tests, files));
			},
			toggleFileList() {
				fileList = fileList === 'open' ? 'closed' : 'open';
			},
			savePanelWidth(width: number) {
				panelWidth = String(width);
			},
			saveFilesWidth(width: number) {
				filesWidth = String(width);
			},
			refresh() {
				openSession(box.threadId)?.refresh();
			},
			foldAll() {
				openSession(box.threadId)?.foldAll();
			},
			reveal(key: string) {
				openSession(box.threadId)?.reveal(key);
			},

			removeComment(threadId: string, id: string) {
				const left = kept(box.comments, threadId, NO_COMMENTS).filter((comment) => comment.id !== id);
				box.comments = { ...box.comments, [threadId]: left };
				openSession(threadId)?.comments(left);
			},
			/** They went out with a message, or came back because the server refused it. */
			setComments(threadId: string, comments: readonly LineComment[]) {
				box.comments = { ...box.comments, [threadId]: comments };
				openSession(threadId)?.comments(comments);
			},
		};
	},
	{ scope: 'app' },
);

export function commentsOf(comments: Readonly<Record<string, readonly LineComment[]>>, threadId: string): readonly LineComment[] {
	return kept(comments, threadId, NO_COMMENTS);
}

export function scopeOf(scopes: Readonly<Record<string, ReviewScope>>, threadId: string, view: DiffPanelView): ReviewScope {
	const picked = kept(scopes, threadId, 'branch');
	if (picked !== 'latest' || view.turns.length > 0) return picked;
	return 'branch';
}
