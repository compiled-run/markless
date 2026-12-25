// What a thread's Changes panel shows: which comparison, its files, and their patches as they arrive.
import {
	CHECKPOINT_DIFF_TRUNCATED_MARKER,
	type EnvironmentId,
	type ReviewDiffPreviewInput,
	type ReviewDiffPreviewSource,
	ThreadId,
	type VcsStatusResult,
} from '@t3tools/contracts';
import { atomCommandFailureMessage, runAtomCommand, selectEnvironmentQueryData } from '@t3tools/client-runtime/state/runtime';
import { branchChangesStatusRevision, revisionedQuery, workingTreeStatusRevision } from '@t3tools/client-runtime/state/revisionedQuery';
import { deriveThreadCheckpointSummaries } from '@t3tools/client-runtime/state/thread-checkpoints';
import * as Equal from 'effect/Equal';
import * as Option from 'effect/Option';
import { AsyncResult, Atom } from 'effect/reactivity';
import type { FileDiffLoadedFiles, FileDiffMetadata } from '@pierre/diffs';
import { type DiffFile, diffFiles, lineTotals, matchesPatch, parsePatch, pathOf, pendingDiff, previousPathOf, sortedByPath } from './diff-patch.ts';
import { connectedClient, readFresh, threadFolderAtom } from './t3-client.ts';

/** `latest`, `branch`, `unstaged`, `turn:<run id>` or `commit:<sha>`: the values of the panel's menu. */
export type ReviewScope = 'latest' | 'branch' | 'unstaged' | `turn:${string}` | `commit:${string}`;

export interface ReviewTurn {
	readonly scope: ReviewScope;
	readonly label: string;
	readonly time: string;
}

export interface ReviewCommit {
	readonly scope: ReviewScope;
	readonly subject: string;
	readonly sha: string;
	readonly ago: string;
}

export interface LineStat {
	readonly additions: number;
	readonly deletions: number;
}

export interface ReviewData {
	/** Which comparison this is; a new one starts with every file open and no scroll position. */
	readonly section: string;
	readonly title: string;
	readonly phase: 'loading' | 'ready' | 'empty' | 'failed' | 'unavailable';
	/** What to say in place of the files, or above them. */
	readonly message: string;
	readonly notice: string;
	/** A patch that could not be read as files, shown as it is. */
	readonly raw: string;
	readonly files: readonly DiffFile[];
	/** Counts by path, known before the patches are. */
	readonly stats: ReadonlyMap<string, LineStat>;
	/** Paths whose patch failed or was cut short. */
	readonly incomplete: ReadonlyMap<string, 'failed' | 'cut'>;
	readonly totals: LineStat;
	/** Files whose patch has not been asked for. */
	readonly remaining: number;
	readonly isRefreshing: boolean;
	readonly head: string;
	readonly base: string;
	readonly turns: readonly ReviewTurn[];
	readonly isRepository: boolean;
}

const FIRST_FILES = 4;
const NO_STATS: ReadonlyMap<string, LineStat> = new Map();
const NO_FAULTS: ReadonlyMap<string, 'failed' | 'cut'> = new Map();
const CUT_SHORT = 'This preview exceeds the size limit. Changes shown are incomplete.';
const shortTime = new Intl.DateTimeFormat(undefined, { hour: 'numeric', minute: '2-digit' });

const EMPTY: ReviewData = {
	section: '',
	title: 'Changes',
	phase: 'loading',
	message: 'Loading changes...',
	notice: '',
	raw: '',
	files: [],
	stats: NO_STATS,
	incomplete: NO_FAULTS,
	totals: { additions: 0, deletions: 0 },
	remaining: 0,
	isRefreshing: false,
	head: '',
	base: '',
	turns: [],
	isRepository: true,
};

type PreviewTarget = { readonly environmentId: EnvironmentId; readonly input: ReviewDiffPreviewInput };

export interface Review {
	compare(scope: ReviewScope, baseRef: string): void;
	hideWhitespace(hidden: boolean): void;
	refresh(): void;
	/** Reads the next files' patches. */
	more(): void;
	/** Reads one file's patch unless it is being read. */
	want(path: string): void;
	/** Reads one file's patch, or reads it again after it failed. */
	load(path: string): void;
	/** Both whole versions of a file, for the lines a patch leaves out. */
	contents(diff: FileDiffMetadata): Promise<FileDiffLoadedFiles>;
	commits(): Promise<{ readonly commits: readonly ReviewCommit[]; readonly note: string }>;
	close(): void;
}

function ago(iso: string): string {
	const minutes = Math.max(0, (Date.now() - Date.parse(iso)) / 60_000);
	if (minutes < 1) return 'now';
	if (minutes < 60) return `${Math.floor(minutes)}m ago`;
	if (minutes < 1440) return `${Math.floor(minutes / 60)}h ago`;
	return `${Math.floor(minutes / 1440)}d ago`;
}

export async function openReview(
	origin: string,
	threadId: string,
	start: { readonly scope: ReviewScope; readonly baseRef: string; readonly hideWhitespace: boolean },
	onReview: (data: ReviewData) => void,
): Promise<Review> {
	const { registry, environmentId, threadState, orchestration, review, vcs } = await connectedClient(origin);
	const thread = threadState.stateAtom(environmentId, ThreadId.make(threadId));
	const choice = Atom.make(start);
	const asked = Atom.make<{ readonly section: string; readonly paths: readonly string[] }>({ section: '', paths: [] });

	// A streaming answer changes the thread many times a second; only these parts matter here.
	const workspace = threadFolderAtom(origin, environmentId, threadId);
	const turnsAtom = Atom.make((get) => {
		const projection = AsyncResult.getOrElse(get(thread), () => null);
		const open = projection === null ? undefined : Option.getOrUndefined(projection.data);
		if (open === undefined) return [];
		return deriveThreadCheckpointSummaries(open)
			.map(({ runId, checkpointTurnCount, completedAt }) => ({ runId: String(runId), count: checkpointTurnCount, completedAt }))
			.toSorted((a, b) => b.count - a.count || b.completedAt.localeCompare(a.completedAt));
	}).pipe(Atom.withEquality((a, b) => JSON.stringify(a) === JSON.stringify(b)));
	const statusAtom = Atom.make((get): VcsStatusResult | null => {
		const cwd = get(workspace);
		return cwd === null ? null : selectEnvironmentQueryData(get(vcs.status({ environmentId, input: { cwd } })));
	}).pipe(Atom.withEquality((a, b) => a === b || Equal.equals(a, b)));

	let preview: PreviewTarget | null = null;
	let source: ReviewDiffPreviewSource | null = null;
	let patchTargets = new Map<string, Parameters<typeof review.diffFilePatch>[0]>();

	const data = Atom.make((get): ReviewData => {
		const { scope, baseRef, hideWhitespace } = get(choice);
		const cwd = get(workspace);
		const turns = get(turnsAtom);
		const status = get(statusAtom);
		const isRepository = status?.isRepo ?? true;
		const shared = {
			...EMPTY,
			isRepository,
			turns: turns.map((turn): ReviewTurn => ({ scope: `turn:${turn.runId}`, label: `Turn ${turn.count}`, time: shortTime.format(new Date(turn.completedAt)) })),
		};
		preview = null;
		source = null;
		if (cwd === null) return shared;
		if (!isRepository) return { ...shared, phase: 'unavailable', message: 'Turn diffs are unavailable because this project is not a git repository.' };

		const turn = scope === 'latest' ? turns[0] : (turns.find((each) => scope === `turn:${each.runId}`) ?? turns[0]);
		if (scope.startsWith('turn:') || (scope === 'latest' && turn)) {
			if (!turn) return { ...shared, phase: 'empty', message: 'No completed turns yet.' };
			const section = `turn:${turn.runId}`;
			const input = { threadId: ThreadId.make(threadId), toTurnCount: turn.count, ignoreWhitespace: hideWhitespace };
			const result: AsyncResult.AsyncResult<{ readonly diff: string }, unknown> =
				turn.count <= 1
					? get(orchestration.fullThreadDiff({ environmentId, input }))
					: get(orchestration.turnDiff({ environmentId, input: { ...input, fromTurnCount: turn.count - 1 } }));
			const answer = AsyncResult.getOrElse(result, () => null);
			const comparison = { ...shared, section, title: turn === turns[0] ? 'Latest turn' : `Turn ${turn.count}` };
			if (answer === null) {
				return result._tag === 'Failure'
					? { ...comparison, phase: 'failed', message: atomCommandFailureMessage(result) }
					: { ...comparison, message: 'Loading checkpoint diff...' };
			}
			return { ...comparison, ...fromPatch(answer.diff, section), isRefreshing: result.waiting };
		}

		const commitSha = scope.startsWith('commit:') ? scope.slice('commit:'.length) : '';
		const kind = commitSha ? 'commit' : scope === 'unstaged' ? 'working-tree' : 'branch-range';
		const section = commitSha ? scope : `${kind}:${baseRef}`;
		const title = commitSha ? `Commit ${commitSha.slice(0, 7)}` : scope === 'unstaged' ? 'Uncommitted' : 'Changes';
		const comparison = { ...shared, section, title };
		const input: ReviewDiffPreviewInput = {
			cwd,
			ignoreWhitespace: hideWhitespace,
			metadataOnly: true,
			...(baseRef ? { baseRef } : {}),
			...(kind === 'commit' ? { commitSha } : { sourceKind: kind }),
		};
		preview = { environmentId, input };
		const revision = scope === 'unstaged' ? workingTreeStatusRevision(status) : branchChangesStatusRevision(status);
		const result = get(revisionedQuery(review.diffPreview(preview), null, revision === undefined || commitSha ? {} : { detail: revision }));
		const answer = selectEnvironmentQueryData(result);
		const loading = { ...comparison, message: commitSha ? 'Loading commit...' : scope === 'unstaged' ? 'Loading uncommitted changes...' : 'Loading changes...' };
		if (answer === null) return result._tag === 'Failure' ? { ...comparison, phase: 'failed', message: atomCommandFailureMessage(result) } : { ...loading, isRefreshing: true };
		source = answer.sources.find((each) => each.kind === kind) ?? null;
		const compared = {
			...loading,
			title: source?.commitSubject ?? title,
			head: source?.headRef ?? status?.refName ?? 'HEAD',
			base: source?.baseRef ?? (baseRef || 'Automatic'),
			isRefreshing: result.waiting,
			notice: answer.incomplete
				? result._tag === 'Failure'
					? 'Showing tracked changes. Untracked changes could not be loaded. Refresh to retry.'
					: 'Showing tracked changes. Checking untracked files...'
				: '',
		};
		const listed = source?.files;
		if (source === null || !listed || !(source.patchesDeferred || source.truncated)) {
			return { ...compared, ...fromPatch(source?.diff ?? '', section, compared.notice) };
		}
		if (listed.length === 0) return answer.incomplete ? compared : { ...compared, phase: 'empty', message: 'No net changes in this selection.' };

		const files = sortedByPath(listed, (file) => file.path);
		const want = get(asked);
		const paths = new Set([...files.slice(0, FIRST_FILES).map((file) => file.path), ...(want.section === section ? want.paths : [])]);
		const incomplete = new Map<string, 'failed' | 'cut'>();
		patchTargets = new Map();
		let isReading = false;
		const diffs = files.flatMap((file): readonly FileDiffMetadata[] => {
			if (!paths.has(file.path)) return [pendingDiff(file, section)];
			const target = {
				environmentId,
				input: {
					cacheKey: section,
					preview: input,
					request: {
						cwd,
						ignoreWhitespace: hideWhitespace,
						...(baseRef ? { baseRef } : {}),
						...(kind === 'commit' ? { commitSha: source!.id } : {}),
						...(source!.mergeBase ? { mergeBase: source!.mergeBase } : {}),
						file: { path: file.path, previousPath: file.previousPath, sourceKind: kind as ReviewDiffPreviewSource['kind'], ...(file.changeType ? { changeType: file.changeType } : {}) },
					},
				},
			};
			patchTargets.set(file.path, target);
			const read = get(review.diffFilePatch(target));
			isReading ||= read.waiting || read._tag === 'Initial';
			const patch = selectEnvironmentQueryData(read);
			const parsed = patch === null ? null : parsePatchOnce(patch.diff, section);
			const loaded = parsed?.kind === 'files' ? parsed.files.filter((each) => pathOf(each) === file.path) : [];
			if (patch?.truncated) incomplete.set(file.path, 'cut');
			else if (read._tag === 'Failure' || (patch !== null && loaded.length === 0)) incomplete.set(file.path, 'failed');
			return loaded.length > 0 ? loaded : [pendingDiff(file, section)];
		});
		return {
			...compared,
			phase: 'ready',
			message: '',
			files: diffFiles(diffs),
			stats: new Map(files.map((file) => [file.path, file])),
			incomplete,
			totals: files.reduce((total, file) => ({ additions: total.additions + file.additions, deletions: total.deletions + file.deletions }), { additions: 0, deletions: 0 }),
			remaining: files.length - paths.size,
			isRefreshing: compared.isRefreshing || isReading,
		};
	});

	const stop = registry.subscribe(data, onReview, { immediate: true });
	const ask = (more: readonly string[]) => {
		const section = registry.get(data).section;
		registry.update(asked, (now) => ({ section, paths: [...new Set([...(now.section === section ? now.paths : []), ...more])] }));
	};

	return {
		compare: (scope, baseRef) => registry.update(choice, (now) => ({ ...now, scope, baseRef })),
		hideWhitespace: (hidden) => registry.update(choice, (now) => ({ ...now, hideWhitespace: hidden })),
		refresh() {
			if (preview === null) return;
			review.markDiffPreviewUserRefresh(registry, preview);
			registry.refresh(review.diffPreview(preview));
		},
		more: () => ask(registry.get(data).files.filter((file) => file.isPending && !patchTargets.has(file.path)).slice(0, FIRST_FILES).map((file) => file.path)),
		want(path) {
			if (!patchTargets.has(path)) ask([path]);
		},
		load(path) {
			const target = patchTargets.get(path);
			if (target) registry.refresh(review.diffFilePatch(target));
			else ask([path]);
		},
		async contents(diff) {
			if (preview === null || source === null) throw new Error('The rest of this file is not available for this comparison.');
			const result = await runAtomCommand(registry, review.diffFileContents, {
				environmentId,
				input: {
					cwd: preview.input.cwd,
					sourceKind: source.kind,
					changeType: diff.type,
					baseRef: source.baseRef,
					headRef: source.headRef,
					oldPath: previousPathOf(diff),
					newPath: pathOf(diff),
				},
			});
			if (result._tag !== 'Success') throw new Error('The rest of this file could not be read.');
			const { oldContents, newContents } = result.value;
			const cacheKey = `${source.diffHash}:${pathOf(diff)}`;
			const newFile = { name: pathOf(diff), contents: newContents, cacheKey: `${cacheKey}:new` };
			if (diff.type === 'rename-pure') return { oldFile: null, newFile };
			if (!matchesPatch(diff, oldContents, newContents)) throw new Error('This file changed since the diff was loaded. Refresh the diff to expand it.');
			return { oldFile: { name: previousPathOf(diff), contents: oldContents, cacheKey: `${cacheKey}:old` }, newFile };
		},
		async commits() {
			const cwd = registry.get(workspace);
			if (cwd === null) return { commits: [], note: 'Loading commits...' };
			const { baseRef } = registry.get(choice);
			const result = await readFresh(registry, review.branchCommits({ environmentId, input: { cwd, ...(baseRef ? { baseRef } : {}) } }));
			const commits = result.commits.map((commit): ReviewCommit => ({ scope: `commit:${commit.sha}`, subject: commit.subject, sha: commit.sha.slice(0, 7), ago: ago(commit.committedAt) }));
			if (commits.length === 0) return { commits, note: 'No commits on this branch.' };
			return { commits, note: result.truncated ? `Showing latest ${commits.length} commits` : '' };
		},
		close: stop,
	};
}

const parsedPatches = new Map<string, ReturnType<typeof parsePatch>>();
// The panel recomputes for every file that arrives; a patch already parsed keeps its identity, and so its row.
function parsePatchOnce(patch: string, section: string): ReturnType<typeof parsePatch> {
	const key = `${section}\n${patch}`;
	let parsed = parsedPatches.get(key);
	if (parsed === undefined) {
		if (parsedPatches.size >= 64) parsedPatches.delete(parsedPatches.keys().next().value!);
		parsedPatches.set(key, (parsed = parsePatch(patch, section)));
	}
	return parsed;
}

function fromPatch(patch: string, section: string, notice = '') {
	const parsed = parsePatchOnce(patch, section);
	if (parsed === null) return { phase: 'empty', message: 'No net changes in this selection.' } as const;
	if (parsed.kind === 'raw') return { phase: 'ready', message: '', raw: parsed.text, notice: parsed.reason } as const;
	return {
		phase: 'ready',
		message: '',
		files: diffFiles(sortedByPath(parsed.files, pathOf)),
		totals: lineTotals(parsed.files),
		notice: patch.endsWith(CHECKPOINT_DIFF_TRUNCATED_MARKER) ? CUT_SHORT : notice,
	} as const;
}
