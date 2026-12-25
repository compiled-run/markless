// The diff itself: the viewer T3 Code uses (@pierre/diffs), with a fold button on each file and comments between the lines.
import { copyText } from './copy-text.ts';
import { CodeView, type CodeViewDiffItem, type CodeViewOptions, type FileDiffLoadedFiles, type FileDiffMetadata, type SelectedLineRange } from '@pierre/diffs';
import { WorkerPoolManager } from '@pierre/diffs/worker';
import DiffsWorker from '@pierre/diffs/worker/worker.js?worker';
import { READABLE_LIGHT_THEME_NAME } from './code-theme.ts';
import { type DiffFile, hashText, pathOf, shortCount } from './diff-patch.ts';
import { DIFF_VIEW_CSS } from './diff-view-css.ts';
import { buildDiffReviewComment, type LineComment, relocateDiffReviewComment, restoreDiffReviewCommentRange } from './line-comments.ts';
import type { LineStat } from './review.ts';

export interface DiffShown {
	readonly section: string;
	readonly title: string;
	readonly files: readonly DiffFile[];
	readonly stats: ReadonlyMap<string, LineStat>;
	readonly incomplete: ReadonlyMap<string, 'failed' | 'cut'>;
	readonly remaining: number;
	readonly collapsed: ReadonlySet<string>;
	readonly comments: readonly LineComment[];
	readonly layout: 'stacked' | 'split';
	readonly isWrapped: boolean;
}

export interface DiffActions {
	fold(key: string, isCollapsed: boolean): void;
	addComment(comment: LineComment): void;
	removeComment(id: string): void;
	/** The first file stands in the page. */
	drawn(): void;
	more(): void;
	/** Reads a file's patch that has not been asked for. */
	want(path: string): void;
	/** Reads it, also again. */
	load(path: string): void;
	contents(diff: FileDiffMetadata): Promise<FileDiffLoadedFiles>;
}

export interface DiffView {
	show(shown: DiffShown): void;
	reveal(key: string): void;
	close(): void;
}

interface Note {
	readonly comment: LineComment;
	readonly isDraft: boolean;
}
interface Notes {
	readonly notes: readonly Note[];
}

let pool: WorkerPoolManager | undefined;
// Kept for the life of the page: starting it again costs more than the idle workers do.
function workers(): WorkerPoolManager {
	pool ??= new WorkerPoolManager(
		{ workerFactory: () => new DiffsWorker(), poolSize: Math.max(2, Math.min(6, Math.floor((navigator.hardwareConcurrency || 4) / 2))), totalASTLRUCacheSize: 240 },
		{ theme: READABLE_LIGHT_THEME_NAME, preferredHighlighter: 'highlights', tokenizeMaxLineLength: 1_000, useTokenTransformer: true },
	);
	return pool;
}

function make<K extends keyof HTMLElementTagNameMap>(tag: K, className: string, text = ''): HTMLElementTagNameMap[K] {
	const node = document.createElement(tag);
	node.className = className;
	if (text) node.textContent = text;
	return node;
}

function makeButton(className: string, label: string, onClick: () => void): HTMLButtonElement {
	const button = make('button', className);
	button.type = 'button';
	button.setAttribute('aria-label', label);
	button.addEventListener('click', (event) => {
		event.stopPropagation();
		onClick();
	});
	return button;
}

const icon = (path: string) => `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${path}</svg>`;
const CHEVRON = icon('<path d="m6 9 6 6 6-6"/>');
const COPY = icon('<rect width="14" height="14" x="8" y="8" rx="2"/><path d="M4 16c-1.1 0-2-.9-2-2V4c0-1.1.9-2 2-2h10c1.1 0 2 .9 2 2"/>');
const DONE = icon('<path d="M20 6 9 17l-5-5"/>');
const REMOVE = icon('<path d="M18 6 6 18M6 6l12 12"/>');

export function mountDiffView(node: HTMLElement, actions: DiffActions): DiffView {
	const manager = workers();
	// Not waited for: the file list needs no colours, and waiting shows it one round trip later.
	manager.initialize().catch(() => {}); // Without workers the viewer colours the code itself.

	const firstFile = new MutationObserver(() => {
		if (!node.querySelector('.diff-fold')) return;
		firstFile.disconnect();
		actions.drawn();
	});
	firstFile.observe(node, { childList: true, subtree: true });

	let shown: DiffShown | null = null;
	let draft: { readonly key: string; readonly version: number; readonly comment: LineComment } | null = null;
	let draftBox: HTMLElement | null = null;

	const fileFor = (diff: FileDiffMetadata) => shown?.files.find((file) => file.diff === diff || (file.path === pathOf(diff) && file.diff.type === diff.type));

	// The viewer asks for these again on every change. Given the same element it leaves it alone, so a press or the keyboard's place is not lost.
	const drawn = new Map<string, { readonly from: string; readonly element: HTMLElement }>();
	const keep = <T extends HTMLElement>(part: string, from: string, draw: () => T): T => {
		const last = drawn.get(part);
		if (last?.from === from) return last.element as T;
		const element = draw();
		drawn.set(part, { from, element });
		return element;
	};

	const foldButton = (diff: FileDiffMetadata) => {
		const file = fileFor(diff);
		if (!file) return undefined;
		const isCollapsed = file.isPending || shown!.collapsed.has(file.key);
		const button = keep(`fold:${file.key}`, '', () => {
			const made = makeButton('diff-fold', '', () => {
				const now = shown?.files.find((each) => each.key === file.key);
				if (now) toggle(now);
			});
			made.dataset.diffFileKey = file.key;
			made.innerHTML = CHEVRON;
			return made;
		});
		button.setAttribute('aria-label', `${isCollapsed ? 'Expand' : 'Collapse'} ${file.path}`);
		button.setAttribute('aria-expanded', String(!isCollapsed));
		if (file.isPending) watchPending.observe(button);
		return button;
	};

	// A listed file is read when its row comes near the view, as T3 does.
	const watchPending = new IntersectionObserver((entries) => {
		for (const entry of entries) {
			const key = (entry.target as HTMLElement).dataset.diffFileKey;
			const file = entry.isIntersecting ? shown?.files.find((each) => each.key === key) : undefined;
			if (!file?.isPending || shown!.incomplete.has(file.path)) continue;
			watchPending.unobserve(entry.target);
			actions.want(file.path);
		}
	}, { root: node, rootMargin: '600px' });

	const fileExtras = (diff: FileDiffMetadata) => {
		const path = pathOf(diff);
		const fault = shown?.incomplete.get(path);
		return keep(`extras:${path}`, fault ?? '', () => drawExtras(path, fault));
	};

	const drawExtras = (path: string, fault: 'failed' | 'cut' | undefined) => {
		const extras = make('span', 'diff-file-extras');
		let shownFor = 0;
		const copy = makeButton('diff-copy', 'Copy file path', () => {
			void copyText(path).then((isCopied) => {
				if (isCopied) copy.innerHTML = DONE;
				copy.setAttribute('aria-label', isCopied ? 'Copied' : 'Could not copy');
				clearTimeout(shownFor);
				shownFor = window.setTimeout(() => {
					copy.innerHTML = COPY;
					copy.setAttribute('aria-label', 'Copy file path');
				}, 2_000);
			});
		});
		copy.innerHTML = COPY;
		extras.append(copy);
		if (fault === 'cut') extras.append(make('span', 'diff-file-note', 'Too large to show in full'));
		if (fault === 'failed') {
			const retry = makeButton('diff-file-retry', `Retry loading ${path}`, () => actions.load(path));
			retry.textContent = 'Could not load. Retry';
			extras.append(retry);
		}
		return extras;
	};

	const fileCounts = (diff: FileDiffMetadata) => {
		const stat = shown?.stats.get(pathOf(diff));
		if (!stat) return undefined;
		return keep(`counts:${pathOf(diff)}`, `${stat.additions}:${stat.deletions}`, () => {
			const counts = make('span', 'diff-counts');
			counts.append(make('span', 'diff-added', `+${shortCount(stat.additions)}`), make('span', 'diff-removed', `-${shortCount(stat.deletions)}`));
			return counts;
		});
	};

	const draftNote = (comment: LineComment): HTMLElement => {
		if (draftBox) return draftBox;
		const box = make('div', 'diff-draft');
		const field = make('textarea', 'diff-draft-field');
		field.placeholder = 'Add a comment…';
		field.rows = 2;
		field.setAttribute('aria-label', `Comment on lines ${comment.rangeLabel}`);
		const isMac = /mac/i.test(navigator.platform);
		const row = make('div', 'diff-draft-row');
		const submit = makeButton('diff-button diff-button-main', 'Comment', () => finish(field.value));
		submit.textContent = 'Comment';
		submit.disabled = true;
		const cancel = makeButton('diff-button', 'Cancel', () => finish(null));
		cancel.textContent = 'Cancel';
		// T3's Quote: the lines go into the message without a word about them.
		const quote = makeButton('diff-button', 'Quote', () => finish(field.value, true));
		quote.textContent = 'Quote';
		row.append(make('span', 'diff-draft-hint', `${isMac ? '⌘' : 'Ctrl'} + Enter to send`), cancel, quote, submit);
		field.addEventListener('input', () => {
			submit.disabled = field.value.trim() === '';
		});
		box.addEventListener('pointerdown', (event) => event.stopPropagation());
		box.addEventListener('keydown', (event) => {
			event.stopPropagation();
			if (event.isComposing) return;
			if (event.key === 'Escape') finish(null);
			if (event.key === 'Enter' && (event.metaKey || event.ctrlKey) && !submit.disabled) finish(field.value);
		});
		box.append(field, row);
		draftBox = box;
		requestAnimationFrame(() => field.focus({ preventScroll: true }));
		return box;
	};

	const savedNote = (comment: LineComment): HTMLElement => {
		const box = make('div', 'diff-note');
		box.append(make('span', 'diff-note-range', comment.rangeLabel), make('p', 'diff-note-text', comment.text || 'Quoted in your message'));
		const remove = makeButton('diff-copy', 'Delete comment', () => actions.removeComment(comment.id));
		remove.innerHTML = REMOVE;
		box.append(remove);
		return box;
	};

	const footer = make('div', 'diff-more');
	footer.setAttribute('role', 'status');
	footer.setAttribute('aria-label', 'Loading more files');
	const watchFooter = new IntersectionObserver((entries) => {
		if (entries.some((entry) => entry.isIntersecting) && shown && shown.remaining > 0) actions.more();
	}, { root: node, rootMargin: '600px' });
	watchFooter.observe(footer);

	const beginComment = (range: SelectedLineRange, key: string) => {
		const file = shown?.files.find((each) => each.key === key);
		if (!file || !shown) return;
		const comment = buildDiffReviewComment({
			id: `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`,
			sectionId: shown.section,
			sectionTitle: shown.title,
			filePath: file.path,
			fileDiff: file.diff,
			range,
			text: '',
		});
		if (!comment) return;
		draftBox = null;
		draft = { key, version: file.version, comment };
		render();
	};

	// T3 keeps a turn's patch, not its files, so the lines around it cannot be opened.
	const hasWholeFiles = () => shown !== null && !shown.section.startsWith('turn:');

	const options = (): CodeViewOptions<Notes, undefined> => ({
		theme: READABLE_LIGHT_THEME_NAME,
		themeType: 'light',
		preferredHighlighter: 'highlights',
		lineDiffType: 'none',
		diffStyle: shown?.layout === 'split' ? 'split' : 'unified',
		overflow: shown?.isWrapped ? 'wrap' : 'scroll',
		stickyHeaders: true,
		unsafeCSS: shown && shown.stats.size > 0 ? `${DIFF_VIEW_CSS}\n[data-additions-count], [data-deletions-count] { display: none; }` : DIFF_VIEW_CSS,
		itemMetrics: { diffHeaderHeight: 32, hunkSeparatorHeight: 24, spacing: 0, paddingTop: 0, paddingBottom: 8 },
		layout: { paddingTop: 0, paddingBottom: 0, gap: 0 },
		enableGutterUtility: draft === null,
		enableLineSelection: draft === null,
		...(hasWholeFiles() ? { loadDiffFiles: actions.contents } : {}),
		...callbacks,
	});

	const callbacks: CodeViewOptions<Notes, undefined> = {
		renderHeaderPrefix: (...args: unknown[]) => foldButton(args[0] as FileDiffMetadata),
		renderHeaderFilenameSuffix: (...args: unknown[]) => fileExtras(args[0] as FileDiffMetadata),
		renderHeaderMetadata: (...args: unknown[]) => fileCounts(args[0] as FileDiffMetadata),
		renderCodeViewFooter: () => footer,
		renderAnnotation: (...args: unknown[]) => {
			const { metadata } = args[0] as { readonly metadata: Notes };
			const box = make('div', 'diff-notes');
			for (const note of metadata.notes) box.append(note.isDraft ? draftNote(note.comment) : savedNote(note.comment));
			return box;
		},
		onGutterUtilityClick: (...args: unknown[]) => {
			const context = args.at(-1) as { readonly item: { readonly id: string } };
			beginComment(args[0] as SelectedLineRange, context.item.id);
		},
		onItemCollapsedChange: (_item, next) => actions.fold(next.id, next.collapsed === true),
	};

	const viewer = new CodeView<Notes>(options(), manager);
	viewer.setup(node);
	let shownOptions = '';

	const toggle = (file: DiffFile) => {
		if (file.isPending) actions.load(file.path);
		actions.fold(file.key, !file.isPending && !shown!.collapsed.has(file.key));
	};

	const itemOf = (file: DiffFile): CodeViewDiffItem<Notes> => {
		const notes = shown!.comments.filter((comment) => comment.sectionId === shown!.section && comment.filePath === file.path).map((comment): Note => ({ comment, isDraft: false }));
		if (draft?.key === file.key) notes.push({ comment: draft.comment, isDraft: true });
		const annotations = new Map<string, { side: 'additions' | 'deletions'; lineNumber: number; metadata: { notes: Note[] } }>();
		for (const note of notes) {
			const range = note.isDraft ? note.comment.selection : restoreDiffReviewCommentRange(file.diff, note.comment);
			if (!range) continue;
			const side = (range.endSide ?? range.side) === 'deletions' ? 'deletions' : 'additions';
			const place = `${side}:${range.end}`;
			const there = annotations.get(place);
			if (there) there.metadata.notes.push(note);
			else annotations.set(place, { side, lineNumber: range.end, metadata: { notes: [note] } });
		}
		const isCollapsed = file.isPending || shown!.collapsed.has(file.key);
		const fault = shown!.incomplete.get(file.path) ?? '';
		return {
			id: file.key,
			type: 'diff',
			fileDiff: file.diff,
			annotations: [...annotations.values()],
			collapsed: isCollapsed,
			version: hashText(`${file.version}:${isCollapsed}:${fault}:${notes.map((note) => `${note.comment.id}:${note.isDraft}:${note.comment.rangeLabel}:${note.comment.text}`).join()}`),
		};
	};

	function render(): void {
		if (!shown) return;
		const key = `${shown.layout}:${shown.isWrapped}:${shown.stats.size > 0}:${draft === null}:${hasWholeFiles()}`;
		if (key !== shownOptions) {
			shownOptions = key;
			viewer.setOptions(options());
		}
		const waiting = Math.min(shown.remaining, 4);
		if (footer.childElementCount !== waiting) footer.replaceChildren(...Array.from({ length: waiting }, () => make('i', 'diff-more-file')));
		viewer.setItems(shown.files.map(itemOf));
		viewer.render(true);
	}

	function finish(text: string | null, isQuote = false): void {
		const comment = draft?.comment;
		if (!comment || (text !== null && !isQuote && text.trim() === '')) return;
		draft = null;
		draftBox = null;
		viewer.clearSelectedLines();
		render();
		if (text !== null) actions.addComment({ ...comment, text: text.trim() });
	}

	const onClick = (event: MouseEvent) => {
		const path = event.composedPath();
		if (path.some((each) => each instanceof HTMLButtonElement || each instanceof HTMLAnchorElement || each instanceof HTMLTextAreaElement)) return;
		const header = path.find((each): each is HTMLElement => each instanceof HTMLElement && each.hasAttribute('data-diffs-header'));
		const root = header?.getRootNode();
		const key = root instanceof ShadowRoot ? root.host.querySelector<HTMLElement>('[data-diff-file-key]')?.dataset.diffFileKey : undefined;
		const file = shown?.files.find((each) => each.key === key);
		if (file) toggle(file);
	};
	node.addEventListener('click', onClick);

	return {
		show(next) {
			if (shown && shown.section !== next.section) {
				draft = null;
				draftBox = null;
				viewer.clearSelectedLines();
				drawn.clear();
				node.scrollTop = 0;
			}
			shown = next;
			const file = next.files.find((each) => each.key === draft?.key);
			if (draft && !file) draft = null;
			// The quoted lines can move when the file changes; the draft follows them.
			else if (draft && file && file.version !== draft.version) draft = { ...draft, version: file.version, comment: relocateDiffReviewComment(file.diff, draft.comment) ?? draft.comment };
			render();
		},
		reveal: (key) => viewer.scrollTo({ type: 'item', id: key, align: 'start' }),
		close() {
			node.removeEventListener('click', onClick);
			firstFile.disconnect();
			watchFooter.disconnect();
			watchPending.disconnect();
			viewer.cleanUp();
		},
	};
}
