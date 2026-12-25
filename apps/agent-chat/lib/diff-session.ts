// One thread's open Changes panel: its comparison, its viewer, and which files are folded.
import { isTestChangedFile } from '@t3tools/shared/changedFileKind';
import type { DiffFile } from './diff-patch.ts';
import type { DiffView } from './diff-view.ts';
import type { LineComment } from './line-comments.ts';
import { openReview, type Review, type ReviewCommit, type ReviewData, type ReviewScope, type ReviewTurn } from './review.ts';

export interface DiffSettings {
	readonly layout: 'stacked' | 'split';
	readonly isWrapped: boolean;
	readonly hideWhitespace: boolean;
	readonly hideTests: boolean;
	/** Files start open; one the reader folds or opens stays that way. */
	readonly startsOpen: boolean;
}

export function diffSettings(layout: string, wrap: string, whitespace: string, tests: string, files: string): DiffSettings {
	return { layout: layout === 'split' ? 'split' : 'stacked', isWrapped: wrap === 'on', hideWhitespace: whitespace === 'hidden', hideTests: tests === 'hidden', startsOpen: files === 'expanded' };
}

export interface DiffFileRow {
	readonly key: string;
	readonly name: string;
	readonly folder: string;
	readonly status: 'added' | 'deleted' | 'renamed' | 'modified';
}

/** The panel's words and lists; the patches themselves stay out of page state. */
export interface DiffPanelView {
	readonly section: string;
	readonly title: string;
	readonly phase: ReviewData['phase'];
	/** The viewer shows the first files: its code and colours come after the list. */
	readonly isDrawn: boolean;
	readonly message: string;
	readonly notice: string;
	readonly raw: string;
	readonly head: string;
	readonly base: string;
	readonly additions: number;
	readonly deletions: number;
	readonly turns: readonly ReviewTurn[];
	readonly rows: readonly DiffFileRow[];
	readonly testFiles: number;
	readonly allFolded: boolean;
	readonly isRefreshing: boolean;
	readonly isRepository: boolean;
}

export const NO_DIFF: DiffPanelView = {
	section: '',
	title: 'Changes',
	phase: 'loading',
	isDrawn: false,
	message: 'Loading changes...',
	notice: '',
	raw: '',
	head: '',
	base: '',
	additions: 0,
	deletions: 0,
	turns: [],
	rows: [],
	testFiles: 0,
	allFolded: false,
	isRefreshing: false,
	isRepository: true,
};

const STATUS = { new: 'added', deleted: 'deleted', 'rename-pure': 'renamed', 'rename-changed': 'renamed', change: 'modified' } as const;

/** The panel after an event it caused: every file folded, or every file open again. */
export function foldAll(files: readonly DiffFile[], folded: ReadonlySet<string>): Set<string> {
	const next = new Set(folded);
	const isAllFolded = files.length > 0 && files.every((file) => folded.has(file.key));
	for (const file of files) {
		if (isAllFolded) next.delete(file.key);
		else next.add(file.key);
	}
	return next;
}

export interface DiffSession {
	compare(scope: ReviewScope, baseRef: string): void;
	settings(settings: DiffSettings): void;
	comments(comments: readonly LineComment[]): void;
	refresh(): void;
	foldAll(): void;
	reveal(key: string): void;
	commits(): Promise<{ readonly commits: readonly ReviewCommit[]; readonly note: string }>;
	/** Draws the diff in an element; the returned function takes it out. */
	mount(node: HTMLElement): () => void;
	close(): void;
}

// Files not as they start. Outlives the panel, so they are still so when it is closed and opened again; a reload forgets them.
const turnedByThread = new Map<string, Map<string, ReadonlySet<string>>>();

function turnedFiles(threadId: string): Map<string, ReadonlySet<string>> {
	const known = turnedByThread.get(threadId) ?? new Map<string, ReadonlySet<string>>();
	turnedByThread.set(threadId, known);
	return known;
}

export function openDiffSession(input: {
	readonly origin: string;
	readonly threadId: string;
	readonly scope: ReviewScope;
	readonly baseRef: string;
	readonly settings: DiffSettings;
	readonly comments: readonly LineComment[];
	readonly onView: (view: DiffPanelView) => void;
	readonly onComments: (comments: readonly LineComment[]) => void;
}): DiffSession {
	let { scope, baseRef, settings, comments } = input;
	let review: Review | null = null;
	let view: DiffView | null = null;
	let data: ReviewData | null = null;
	let isClosed = false;
	let isDrawn = false;
	// Kept by comparison, so going back to one finds it as it was left.
	const turned = turnedFiles(input.threadId);
	const section = () => `${settings.startsOpen ? 'open' : 'folded'}:${data?.section ?? ''}`;
	let revealWhenLoaded = '';

	const folded = () => {
		const others = turned.get(section());
		return new Set((data?.files ?? []).map((file) => file.key).filter((key) => (others?.has(key) ?? false) === settings.startsOpen));
	};
	const files = () => (data?.files ?? []).filter((file) => !settings.hideTests || !isTestChangedFile(file.path));

	const draw = () => {
		if (!data || !view || data.phase !== 'ready' || data.raw) return;
		view.show({ section: data.section, title: data.title, files: files(), stats: data.stats, incomplete: data.incomplete, remaining: data.remaining, collapsed: folded(), comments, layout: settings.layout, isWrapped: settings.isWrapped });
		if (revealWhenLoaded === '') return;
		view.reveal(revealWhenLoaded);
		if (!files().find((file) => file.key === revealWhenLoaded)?.isPending) revealWhenLoaded = '';
	};
	const tell = () => {
		if (!data) return;
		const shown = files();
		input.onView({
			section: data.section,
			title: data.title,
			phase: data.phase,
			isDrawn,
			message: data.message,
			notice: data.notice,
			raw: data.raw,
			head: data.head,
			base: data.base,
			additions: data.totals.additions,
			deletions: data.totals.deletions,
			turns: data.turns,
			rows: shown.map((file) => {
				const cut = file.path.lastIndexOf('/');
				return { key: file.key, name: file.path.slice(cut + 1), folder: cut < 0 ? '' : file.path.slice(0, cut), status: STATUS[file.diff.type] };
			}),
			testFiles: data.files.filter((file) => isTestChangedFile(file.path)).length,
			allFolded: shown.length > 0 && shown.every((file) => folded().has(file.key)),
			isRefreshing: data.isRefreshing,
			isRepository: data.isRepository,
		});
	};
	const setFolds = (next: Set<string>) => {
		turned.set(section(), new Set((data?.files ?? []).map((file) => file.key).filter((key) => next.has(key) === settings.startsOpen)));
		draw();
		tell();
	};

	void openReview(input.origin, input.threadId, { scope, baseRef, hideWhitespace: settings.hideWhitespace }, (next) => {
		// While another whitespace setting or a refresh loads, the comparison on screen stays.
		if (data && next.phase === 'loading' && next.section === data.section && data.phase === 'ready') data = { ...data, isRefreshing: true };
		else data = next;
		draw();
		tell();
	}).then((opened) => {
		if (isClosed) return opened.close();
		review = opened;
		// Chosen while the connection was still opening.
		opened.compare(scope, baseRef);
		opened.hideWhitespace(settings.hideWhitespace);
	});

	return {
		compare(nextScope, nextBase) {
			scope = nextScope;
			baseRef = nextBase;
			review?.compare(scope, baseRef);
		},
		settings(next) {
			const { hideWhitespace } = settings;
			settings = next;
			if (next.hideWhitespace !== hideWhitespace) review?.hideWhitespace(next.hideWhitespace);
			draw();
			tell();
		},
		comments(next) {
			comments = next;
			draw();
		},
		refresh: () => review?.refresh(),
		foldAll: () => setFolds(foldAll(files(), folded())),
		reveal(key) {
			const file = files().find((each) => each.key === key);
			if (!file) return;
			const open = new Set(folded());
			open.delete(key);
			revealWhenLoaded = key;
			setFolds(open);
			if (file.isPending) review?.want(file.path);
		},
		commits: async () => review?.commits() ?? { commits: [], note: 'Loading commits...' },
		mount(node) {
			let isGone = false;
			void import('./diff-view.ts').then(({ mountDiffView }) => {
				if (isGone) return;
				view = mountDiffView(node, {
					fold(key, isFolded) {
						const next = new Set(folded());
						if (isFolded) next.add(key);
						else next.delete(key);
						setFolds(next);
					},
					addComment: (comment) => input.onComments([...comments, comment]),
					removeComment: (id) => input.onComments(comments.filter((comment) => comment.id !== id)),
					drawn() {
						isDrawn = true;
						tell();
					},
					more: () => review?.more(),
					want: (path) => review?.want(path),
					load: (path) => review?.load(path),
					contents: (diff) => (review ? review.contents(diff) : Promise.reject(new Error('Not connected.'))),
				});
				draw();
			});
			return () => {
				isGone = true;
				isDrawn = false;
				view?.close();
				view = null;
			};
		},
		close() {
			isClosed = true;
			review?.close();
			view?.close();
			view = null;
		},
	};
}

// It holds a socket and elements, so it stays out of page state.
let current: { readonly threadId: string; readonly session: DiffSession } | null = null;

/** Draws a thread's changes in `node` until the returned function runs. */
export function startSession(node: HTMLElement, options: Parameters<typeof openDiffSession>[0]): () => void {
	const isOpen = () => current?.session === session;
	const session = openDiffSession({ ...options, onView: (view) => isOpen() && options.onView(view) });
	current = { threadId: options.threadId, session };
	session.mount(node);
	return () => {
		session.close();
		if (isOpen()) current = null;
	};
}

export function openSession(threadId: string): DiffSession | null {
	return current?.threadId === threadId ? current.session : null;
}
