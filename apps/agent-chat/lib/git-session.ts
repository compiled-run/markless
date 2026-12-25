// The git side of the open thread's folder: what T3 reports about it, what is running, and what is being asked. After T3 Code's GitActionsControl.tsx and BranchToolbarBranchSelector.tsx (MIT).
import { AuthSourceControlWriteScope, type GitActionProgressEvent, type GitStackedAction, sessionGrantsScope, ProjectId, T3_PROJECT_FILE_NAME, ThreadId, type VcsRef, type VcsStatusResult } from '@t3tools/contracts';
import { gitCommandErrorDetail, thrownErrorMessage } from '@t3tools/client-runtime/errors';
import { type AtomCommandResult, isAtomCommandInterrupted, runAtomCommand, selectEnvironmentQueryData, squashAtomCommandFailure } from '@t3tools/client-runtime/state/runtime';
import { branchChangesStatusRevision, revisionedQuery } from '@t3tools/client-runtime/state/revisionedQuery';
import { deriveThreadRuntime, threadRuntimeHasInterruptibleRun } from '@t3tools/client-runtime/state/thread-execution';
import { requiresDefaultBranchConfirmation } from '@t3tools/client-runtime/state/vcs';
import { deriveLocalBranchNameFromRemoteRef } from '@t3tools/shared/git';
import { resolveNewThreadEnvMode, resolveProjectSettings } from '@t3tools/shared/projectSettings';
import { parseT3ProjectFile } from '@t3tools/shared/t3ProjectFile';
import * as DateTime from 'effect/DateTime';
import * as Equal from 'effect/Equal';
import * as Option from 'effect/Option';
import { AsyncResult, Atom } from 'effect/reactivity';
import {
	type BranchRow,
	branchRows,
	branchTarget,
	type ChangesTotals,
	changesTotals,
	type DefaultBranchQuestion,
	defaultBranchQuestion,
	gitMenu,
	type GitMenuItem,
	gitNotice,
	NO_WRITING,
	quickAction,
	type QuickAction,
	runningAction,
	type RunningAction,
} from './git-rules.ts';
import { branchLabel, defaultBase, makesWorktree, type NewPlace, type NewPlaceView, NO_PLACE, previousWorktree } from './new-place.ts';
import { connectedClient, isScratchFolder, randomUUID } from './t3-client.ts';

export interface CommitFile {
	readonly path: string;
	readonly additions: number;
	readonly deletions: number;
	readonly isIncluded: boolean;
}

export interface CommitDraft {
	readonly branch: string;
	readonly isDefaultBranch: boolean;
	/** What a refused commit was called, to start from the next time. */
	readonly message: string;
	readonly phase: 'loading' | 'ready' | 'failed';
	readonly failure: string;
	readonly files: readonly CommitFile[];
	readonly included: number;
	readonly additions: number;
	readonly deletions: number;
}

export interface GitView {
	/** `loading` until T3 has said what the folder is; `plain` is a folder without git. */
	readonly phase: 'loading' | 'plain' | 'repository';
	readonly folder: string;
	readonly mayWrite: boolean;
	readonly branch: string;
	readonly isSwitching: boolean;
	readonly quick: QuickAction;
	readonly menu: readonly GitMenuItem[];
	readonly notice: string;
	readonly running: RunningAction | null;
	/** What the last action did, shown for a while in place of the button. */
	readonly done: { readonly title: string; readonly note: string } | null;
	readonly changes: ChangesTotals;
	readonly asking: 'nothing' | 'commit' | 'default-branch' | 'publish';
	readonly question: DefaultBranchQuestion;
	readonly commit: CommitDraft;
	readonly branches: readonly BranchRow[];
	readonly branchesNote: string;
	/** Where a thread not sent yet will work. */
	readonly start: NewPlaceView;
}

const NO_COMMIT: CommitDraft = { branch: '', isDefaultBranch: false, message: '', phase: 'loading', failure: '', files: [], included: 0, additions: 0, deletions: 0 };
const NO_QUESTION: DefaultBranchQuestion = { title: '', description: '', continueLabel: '', refusal: '' };
export const NO_GIT: GitView = {
	phase: 'loading',
	folder: '',
	mayWrite: false,
	branch: '',
	isSwitching: false,
	quick: quickAction(null, false),
	menu: [],
	notice: '',
	running: null,
	done: null,
	changes: { additions: 0, deletions: 0, note: '' },
	asking: 'nothing',
	question: NO_QUESTION,
	commit: NO_COMMIT,
	branches: [],
	branchesNote: '',
	start: NO_PLACE,
};

export interface Problem {
	readonly title: string;
	readonly note: string;
}

interface ActionRequest {
	readonly action: GitStackedAction;
	readonly message?: string;
	readonly paths?: readonly string[];
	readonly onNewBranch?: boolean;
	readonly expectedBranch?: string;
}

/** One thing is asked at a time. */
type Asking = { readonly kind: 'nothing' | 'commit' | 'publish' } | { readonly kind: 'default-branch'; readonly branch: string; readonly includesCommit: boolean; readonly request: ActionRequest };

const DONE_FOR = 10_000;
const PAGE = 100;
/** How long a message waits to hear what its folder is. */
const START_WAIT = 5_000;

function reasonOf(result: AtomCommandResult<unknown, unknown>): string {
	if (result._tag !== 'Failure') return '';
	const error = squashAtomCommandFailure(result);
	return gitCommandErrorDetail(error) ?? thrownErrorMessage(error) ?? 'An error occurred.';
}

export interface GitSession {
	quick(): void;
	pick(id: string): void;
	askNothing(): void;
	/** Leaves one file out of the commit or takes it back in. */
	toggleFile(path: string): void;
	toggleAllFiles(): void;
	readFilesAgain(): void;
	commit(message: string, onNewBranch: boolean): Promise<void>;
	continueOnDefault(onNewBranch: boolean): void;
	cancel(): void;
	initialize(): Promise<void>;
	/** T3 publishes no status for commits made in a terminal, so opening a menu asks. */
	refresh(): void;
	/** Opening the menu reads the files a commit would take, so its dialog opens complete. */
	menu(isOpen: boolean): void;
	openBranches(): void;
	searchBranches(typed: string): void;
	moreBranches(): void;
	pickBranch(name: string): Promise<void>;
	compareWith(baseRef: string, hideWhitespace: boolean): void;
	pickWorkspace(kind: 'local' | 'worktree' | 'previous'): void;
	startFromRemote(isRemote: boolean): void;
	/** Where the new thread goes, once that is known. */
	settledStart(): Promise<NewPlaceView>;
	close(): void;
}

/** An open thread, or the one being written for a project, whose place is still a choice. */
export type GitSubject =
	| { readonly kind: 'thread'; readonly threadId: string }
	| { readonly kind: 'new'; readonly projectId: string; readonly picked: NewPlace | null; readonly onPick: (place: NewPlace) => void };

export async function openGit(
	origin: string,
	subject: GitSubject,
	start: { readonly baseRef: string; readonly hideWhitespace: boolean },
	onView: (view: GitView) => void,
	onProblem: (problem: Problem) => void,
): Promise<GitSession> {
	const { registry, environmentId, shell, threadState, session, commands, review, vcs, gitActions, sourceControl, statusOnReturn, server, projects } = await connectedClient(origin);
	const id = subject.kind === 'thread' ? ThreadId.make(subject.threadId) : undefined;
	const picks = Atom.make(subject.kind === 'new' ? subject.picked : null);
	const comparison = Atom.make(start);
	const wantsFiles = Atom.make(false);
	const branchList = Atom.make<{ readonly typed: string; readonly cursors: readonly (number | undefined)[] } | null>(null);

	// What a new thread gets without a pick: the server's settings, the project's own and its t3.json decide.
	const choice = Atom.make((get): NewPlace | null => {
		const picked = get(picks);
		if (picked !== null || subject.kind === 'thread') return picked;
		const config = get(server.configValueAtom(environmentId));
		const snapshot = Option.getOrUndefined(get(shell.stateValueAtom(environmentId)).snapshot);
		const project = snapshot?.projects.find((each) => each.id === subject.projectId);
		if (config === null || project === undefined) return null;
		const read = get(projects.readFile({ environmentId, input: { cwd: project.workspaceRoot, relativePath: T3_PROJECT_FILE_NAME, allowMissing: true } }));
		if (read._tag === 'Initial') return null;
		const file = selectEnvironmentQueryData(read);
		const projectSettings = resolveProjectSettings(config.settings, project.id, project, file && file.exists !== false && !file.truncated ? parseT3ProjectFile(file.contents) : null);
		const mode = resolveNewThreadEnvMode({
			projectSettings,
			workspaceRoot: project.workspaceRoot,
			newProjectsRoot: config.newProjectsRoot,
			projectHasThreads: snapshot!.threads.some((thread) => thread.projectId === project.id),
		});
		return { mode, branch: null, worktree: null, fromRemote: mode === 'worktree' && projectSettings.settings.newWorktreesStartFromOrigin };
	}).pipe(Atom.withEquality((a, b) => JSON.stringify(a) === JSON.stringify(b)));

	const newPlace = Atom.make((get) => {
		if (subject.kind === 'thread') return null;
		const snapshot = Option.getOrUndefined(get(shell.stateValueAtom(environmentId)).snapshot);
		const project = snapshot?.projects.find((each) => each.id === subject.projectId);
		const picked = get(choice);
		if (project === undefined || picked === null) return null;
		return {
			project: project.workspaceRoot,
			folder: project.title,
			worktree: picked.worktree,
			branch: picked.branch,
			hasSession: false,
			isWorking: false,
			isScratch: isScratchFolder(project, get(server.configValueAtom(environmentId))),
			previous: previousWorktree(snapshot!.threads.filter((thread) => thread.projectId === project.id && thread.archivedAt === null).map(({ branch, worktreePath, updatedAt }) => ({ branch, worktreePath, usedAt: DateTime.toEpochMillis(updatedAt) })), picked.worktree),
		};
	});
	// A streaming answer changes the thread many times a second; only these parts matter here.
	const place = Atom.make((get) => {
		if (id === undefined) return get(newPlace);
		const projection = AsyncResult.getOrElse(get(threadState.stateAtom(environmentId, id)), () => null);
		const open = projection === null ? undefined : Option.getOrUndefined(projection.data);
		const project = Option.getOrUndefined(get(shell.stateValueAtom(environmentId)).snapshot)?.projects.find((each) => each.id === open?.thread.projectId);
		if (open === undefined || project === undefined) return null;
		const runtime = deriveThreadRuntime(open);
		return {
			project: project.workspaceRoot,
			folder: project.title,
			worktree: open.thread.worktreePath,
			branch: open.thread.branch,
			hasSession: runtime !== null,
			isWorking: runtime?.status === 'running' || threadRuntimeHasInterruptibleRun(runtime),
			isScratch: false,
			previous: null,
		};
	}).pipe(Atom.withEquality((a, b) => JSON.stringify(a) === JSON.stringify(b)));
	const checkout = Atom.make((get) => {
		const at = get(place);
		return at === null ? null : { environmentId, cwd: at.worktree ?? at.project };
	}).pipe(Atom.withEquality<{ readonly environmentId: typeof environmentId; readonly cwd: string } | null>((a, b) => a?.cwd === b?.cwd));
	const statusRead = Atom.make((get) => {
		const target = get(checkout);
		return target === null ? null : get(vcs.status({ environmentId, input: { cwd: target.cwd } }));
	});
	const statusAtom = Atom.make((get): VcsStatusResult | null => {
		const read = get(statusRead);
		return read === null ? null : selectEnvironmentQueryData(read);
	}).pipe(Atom.withEquality((a, b) => a === b || Equal.equals(a, b)));
	const fullStatus = Atom.make((get) => {
		const target = get(checkout);
		return target === null || !get(wantsFiles) ? null : get(vcs.status({ environmentId, input: { cwd: target.cwd, omitWorkingTreeFiles: false } }));
	});
	const projectRoot = Atom.make((get): string => {
		const at = get(place);
		if (at === null || get(branchList) === null) return '';
		return selectEnvironmentQueryData(get(vcs.status({ environmentId, input: { cwd: at.project } })))?.workingTree.rootPath ?? '';
	});
	const actionAtom = Atom.make((get) => get(gitActions.stateAtom(get(checkout) ?? { environmentId: null, cwd: null })));
	const previewAtom = Atom.make((get) => {
		const target = get(checkout);
		const status = get(statusAtom);
		const revision = branchChangesStatusRevision(status);
		if (target === null || !status?.isRepo || revision === undefined) return null;
		const { baseRef, hideWhitespace } = get(comparison);
		const input = { cwd: target.cwd, ...(baseRef ? { baseRef } : {}), ignoreWhitespace: hideWhitespace, metadataOnly: true, sourceKind: 'branch-range' as const };
		const answer = selectEnvironmentQueryData(get(revisionedQuery(review.diffPreview({ environmentId, input }), null, { detail: revision })));
		return answer?.sources.find((each) => each.kind === 'branch-range') ?? null;
	});
	const mayWrite = Atom.make((get) => {
		const signedIn = get(session.sessionStateAtom(environmentId));
		return signedIn._tag === 'Success' && sessionGrantsScope(signedIn.value, AuthSourceControlWriteScope);
	});

	let shownRefs: { readonly refs: readonly VcsRef[]; readonly next: number | null; readonly total: number } | null = null;
	const refsAtom = Atom.make((get) => {
		const target = get(checkout);
		const asked = get(branchList);
		if (target === null || asked === null) return null;
		const query = asked.typed.trim().replace(/\s+/g, '-');
		const pages = asked.cursors.map((cursor) =>
			get(vcs.listRefs({ environmentId, input: { cwd: target.cwd, ...(query ? { query } : {}), ...(cursor === undefined ? {} : { cursor }), limit: PAGE } })),
		);
		const read = pages.flatMap((page) => AsyncResult.getOrElse(page, () => null) ?? []);
		// A new search keeps the branches on screen until its own arrive.
		if (read.length > 0) {
			const names = new Set<string>();
			const refs = read.flatMap((page) => page.refs).filter((ref) => !names.has(ref.name) && names.add(ref.name));
			shownRefs = { refs, next: read.at(-1)!.nextCursor, total: Math.max(...read.map((page) => page.totalCount)) };
		}
		return { shown: shownRefs, isWaiting: pages.some((page) => page.waiting), hasFailed: pages.some((page) => page._tag === 'Failure') };
	});

	// A new worktree needs a base before its picker is opened.
	const bases = Atom.make((get) => {
		const target = get(checkout);
		if (subject.kind === 'thread' || target === null || !get(statusAtom)?.isRepo) return null;
		return get(vcs.listRefs({ environmentId, input: { cwd: target.cwd, limit: PAGE } }));
	});

	let asking: Asking = { kind: 'nothing' };
	let message = '';
	let excluded: ReadonlySet<string> = new Set();
	let done: GitView['done'] = null;
	let doneTimer: ReturnType<typeof setTimeout> | undefined;
	// The branch just picked, shown until T3's status names another one than it did before the pick.
	let picked: { readonly branch: string; readonly instead: string; readonly isSettled: boolean } | null = null;
	let isInitializing = false;

	const facts = Atom.make((get) => ({
		at: get(place),
		read: get(statusRead),
		status: get(statusAtom),
		full: get(fullStatus),
		action: get(actionAtom),
		preview: get(previewAtom),
		mayWrite: get(mayWrite),
		refs: get(refsAtom),
		typed: get(branchList)?.typed ?? '',
		root: get(projectRoot),
		start: get(choice),
		bases: get(bases),
	}));

	const startOf = ({ at, read, status, start: chosen, bases: listed, refs }: Atom.Type<typeof facts>): NewPlaceView => {
		if (at === null || chosen === null) return NO_PLACE;
		const hasModes = status?.isRepo === true && !at.isScratch;
		const known = listed === null ? [] : (selectEnvironmentQueryData(listed)?.refs ?? []);
		const isNew = makesWorktree(chosen);
		const base = isNew ? (chosen.branch ?? defaultBase(known)) : (status?.refName ?? chosen.branch ?? '');
		const ref = [...known, ...(refs?.shown?.refs ?? [])].find((each) => each.name === base);
		// Without an answer about the folder a worktree that was asked for must not turn into the project's own folder.
		const isAnswered = status !== null || (read?._tag === 'Failure' && chosen.mode === 'local');
		return {
			isKnown: isAnswered && (!hasModes || !isNew || chosen.branch !== null || (listed !== null && listed._tag !== 'Initial')),
			hasModes,
			place: chosen,
			base,
			branchLabel: branchLabel(chosen, base, ref ? ref.isRemote === true : null),
			previous: at.previous,
		};
	};
	const choose = (next: NewPlace) => {
		if (subject.kind !== 'new') return;
		registry.set(picks, next);
		subject.onPick(next);
	};

	const wouldInterrupt = (ref: VcsRef) => {
		const { at, root } = registry.get(facts);
		return at !== null && at.isWorking && branchTarget(ref, at.project, root, at.worktree).nextWorktree !== at.worktree;
	};

	const readDraft = (): CommitDraft => {
		const { status, full: read } = registry.get(facts);
		const answer = read === null ? null : selectEnvironmentQueryData(read);
		// The full list lags behind the short one after a branch change.
		const current = answer !== null && (status === null || answer.refName === status.refName) ? answer : status;
		const isWhole = current !== null && current.workingTree.filesOmitted !== true;
		const failure = !isWhole && read?._tag === 'Failure' && !read.waiting ? 'The changed files could not be read.' : '';
		const files = !isWhole ? [] : current.workingTree.files.map((file) => ({ path: file.path, additions: file.insertions, deletions: file.deletions, isIncluded: !excluded.has(file.path) }));
		const included = files.filter((file) => file.isIncluded);
		return {
			branch: current?.refName ?? '(detached HEAD)',
			isDefaultBranch: current?.isDefaultRef ?? false,
			message,
			phase: failure ? 'failed' : isWhole ? 'ready' : 'loading',
			failure,
			files,
			included: included.length,
			additions: included.reduce((sum, file) => sum + file.additions, 0),
			deletions: included.reduce((sum, file) => sum + file.deletions, 0),
		};
	};

	// A closing dialog fades out with what it was showing.
	let shownDraft = NO_COMMIT;
	let shownQuestion = NO_QUESTION;
	const commitDraft = () => (asking.kind === 'commit' ? (shownDraft = readDraft()) : shownDraft);
	const question = (status: VcsStatusResult | null) =>
		asking.kind === 'default-branch' ? (shownQuestion = defaultBranchQuestion(asking.request.action as Parameters<typeof defaultBranchQuestion>[0], asking.branch, asking.includesCommit, status)) : shownQuestion;

	const show = () => {
		const known = registry.get(facts);
		const { at, read, status, action, preview, mayWrite: canWrite, refs, typed } = known;
		const starts = startOf(known);
		const isBase = subject.kind === 'new' && makesWorktree(starts.place);
		const current = status?.refName ?? '';
		if (picked?.isSettled && (current !== picked.instead || current === picked.branch)) picked = null;
		const isBusy = action.isRunning && (action.operation === 'run_change_request' || action.operation === 'pull' || action.operation === 'publish_repository');
		const quick = isInitializing ? ({ kind: 'hint', label: 'Initializing...', icon: 'commit', hint: '' } as const) : quickAction(status, isBusy);
		const listed = refs?.shown?.refs ?? [];
		const rows = refs === null ? [] : branchRows(listed, typed, at?.project ?? '', wouldInterrupt, !isBase);
		onView({
			phase: status === null ? (read?._tag === 'Failure' ? 'repository' : 'loading') : status.isRepo ? 'repository' : 'plain',
			folder: at?.folder ?? '',
			mayWrite: canWrite,
			branch: picked?.branch ?? current,
			isSwitching: picked !== null && !picked.isSettled,
			quick: canWrite || status === null ? quick : { ...quick, kind: 'hint', hint: NO_WRITING },
			menu: gitMenu(status, isBusy, canWrite),
			notice: gitNotice(status, status === null && read?._tag === 'Failure' ? 'Git status is unavailable.' : ''),
			running: runningAction(action),
			done,
			changes: changesTotals(status, preview),
			asking: asking.kind,
			question: question(status),
			commit: commitDraft(),
			branches: rows,
			branchesNote:
				refs === null
					? ''
					: rows.some((row) => row.isBlocked)
						? 'Stop the current turn to switch worktrees.'
						: refs.shown === null
							? refs.hasFailed
								? 'Failed to load refs.'
								: 'Loading refs...'
							: rows.length === 0
								? 'No refs found.'
								: refs.shown.next !== null
									? `Showing ${listed.length} of ${refs.shown.total} refs`
									: '',
			start: starts,
		});
	};

	const stops = [
		registry.subscribe(facts, show, { immediate: true }),
		registry.mount(Atom.make((get) => {
			const target = get(checkout);
			if (target !== null) get(statusOnReturn(target));
			// The publish dialog opens with the hosts in it.
			const status = get(statusAtom);
			if (status?.isRepo && !status.hasPrimaryRemote) get(sourceControl.discovery({ environmentId, input: {} }));
		})),
	];
	const ask = (next: Asking) => {
		asking = next;
		registry.set(wantsFiles, next.kind === 'commit');
		show();
	};
	const finished = (next: GitView['done']) => {
		clearTimeout(doneTimer);
		done = next;
		if (next !== null) doneTimer = setTimeout(() => finished(null), DONE_FOR);
		show();
	};
	const target = () => {
		const at = registry.get(checkout);
		if (at === null) throw new Error('This thread has no folder yet.');
		return at;
	};

	/** The thread works on this branch now, in this folder. */
	const follow = async (branch: string, worktreePath: string | null | undefined) => {
		const at = registry.get(place);
		if (at === null || (at.branch === branch && worktreePath === undefined)) return true;
		if (id === undefined) {
			const chosen = registry.get(choice);
			if (chosen !== null) choose({ ...chosen, branch, worktree: worktreePath === undefined ? chosen.worktree : worktreePath, mode: (worktreePath ?? null) === null ? 'local' : 'worktree' });
			return true;
		}
		const saved = await runAtomCommand(registry, commands.updateMetadata, {
			environmentId,
			input: worktreePath === undefined ? { threadId: id, branch, expectedBranch: at.branch } : { threadId: id, branch, worktreePath },
		});
		return saved._tag === 'Success';
	};

	async function run(request: ActionRequest): Promise<boolean> {
		const { cwd } = target();
		const commandTarget = { environmentId, cwd };
		if (done !== null) finished(null);
		let createdBranch: string | undefined;
		const result = await runAtomCommand(
			registry,
			gitActions.runStackedAction(commandTarget),
			{
				actionId: randomUUID(),
				action: request.action,
				...(id === undefined ? {} : { threadId: id }),
				...(request.message ? { commitMessage: request.message } : {}),
				...(request.onNewBranch ? { featureBranch: true } : {}),
				...(request.expectedBranch ? { expectedBranch: request.expectedBranch } : {}),
				...(request.paths ? { filePaths: request.paths } : {}),
				onProgress: (event: GitActionProgressEvent) => {
					if ('createdBranch' in event && event.createdBranch) createdBranch = event.createdBranch;
				},
			},
			{ reportFailure: false },
		);
		if (result._tag !== 'Success') {
			// A push stopped after its branch was made leaves the folder on that branch.
			if (isAtomCommandInterrupted(result)) {
				if (createdBranch) await follow(createdBranch, undefined);
				return false;
			}
			onProblem({ title: 'Action failed', note: reasonOf(result) });
			return false;
		}
		const { branch, commit, pr, toast } = result.value;
		if (commit.status === 'created') excluded = new Set();
		if (branch.status === 'created' && branch.name) void follow(branch.name, undefined);
		finished(pr.status === 'created' ? { title: 'Created pull request', note: '' } : { title: toast.title, note: toast.description ?? '' });
		return true;
	}

	/** Runs it, unless it would push the default branch: that is asked first. */
	function begin(request: ActionRequest): Promise<boolean> {
		const status = registry.get(statusAtom);
		if (status?.refName && requiresDefaultBranchConfirmation(request.action, status.isDefaultRef)) {
			const includesCommit = (request.action === 'commit_push' || request.action === 'commit_push_pr') && status.hasWorkingTreeChanges;
			ask({ kind: 'default-branch', branch: status.refName, includesCommit, request });
			return Promise.resolve(false);
		}
		return run(request);
	}

	async function pull(): Promise<void> {
		const { cwd } = target();
		if (done !== null) finished(null);
		const result = await gitActions.track(registry, { environmentId, cwd }, { operation: 'pull', label: 'Pulling latest changes...' }, () =>
			runAtomCommand(registry, vcs.pull, { environmentId, input: { cwd } }, { reportFailure: false }),
		);
		if (result._tag !== 'Success') {
			if (!isAtomCommandInterrupted(result)) onProblem({ title: 'Pull failed', note: reasonOf(result) });
			return;
		}
		const { status, refName, upstreamRef } = result.value;
		finished(
			status === 'pulled'
				? { title: 'Pulled', note: `Updated ${refName} from ${upstreamRef ?? 'upstream'}` }
				: { title: 'Already up to date', note: `${refName} is already synchronized.` },
		);
	}

	async function changeBranch(shown: string, title: string, change: () => Promise<{ readonly branch: string; readonly worktree: string | null } | AtomCommandResult<unknown, unknown>>): Promise<void> {
		const instead = registry.get(statusAtom)?.refName ?? '';
		picked = { branch: shown, instead, isSettled: false };
		show();
		const changed = await change();
		if ('_tag' in changed) {
			picked = null;
			if (!isAtomCommandInterrupted(changed)) onProblem({ title, note: reasonOf(changed) });
		} else {
			picked = { branch: changed.branch, instead, isSettled: true };
			const isFollowed = await follow(changed.branch, changed.worktree);
			if (!isFollowed) picked = null;
		}
		show();
	}

	const refresh = () => {
		const at = registry.get(checkout);
		if (at !== null) void runAtomCommand(registry, vcs.refreshStatus, { environmentId, input: { cwd: at.cwd, omitResult: true } }, { reportFailure: false });
	};

	return {
		quick() {
			const { status, action } = registry.get(facts);
			const next = quickAction(status, action.isRunning);
			if (next.kind === 'publish') ask({ kind: 'publish' });
			else if (next.kind === 'pull') void pull();
			else if (next.kind === 'run') void begin({ action: next.action });
		},
		pick(item) {
			if (item === 'commit' || item === 'publish') ask({ kind: item });
			else if (item === 'push') void begin({ action: 'push' });
			else if (item === 'request') void begin({ action: 'create_pr' });
		},
		askNothing() {
			message = '';
			excluded = new Set();
			ask({ kind: 'nothing' });
		},
		toggleFile(path) {
			const next = new Set(excluded);
			if (!next.delete(path)) next.add(path);
			excluded = next;
			show();
		},
		toggleAllFiles() {
			const { files, included } = commitDraft();
			excluded = included === files.length ? new Set(files.map((file) => file.path)) : new Set();
			show();
		},
		readFilesAgain() {
			const at = registry.get(checkout);
			if (at !== null) registry.refresh(vcs.status({ environmentId, input: { cwd: at.cwd, omitWorkingTreeFiles: false } }));
		},
		async commit(typed, onNewBranch) {
			const draft = commitDraft();
			if (draft.phase !== 'ready' || draft.included === 0) return;
			const written = typed.trim();
			const paths = draft.included < draft.files.length ? draft.files.filter((file) => file.isIncluded).map((file) => file.path) : undefined;
			const branch = registry.get(statusAtom)?.refName ?? undefined;
			ask({ kind: 'nothing' });
			const isDone = await run({ action: 'commit', onNewBranch, ...(written ? { message: written } : {}), ...(paths ? { paths } : {}), ...(branch ? { expectedBranch: branch } : {}) });
			message = isDone ? '' : written;
			show();
		},
		continueOnDefault(onNewBranch) {
			if (asking.kind !== 'default-branch') return;
			const { request, branch } = asking;
			ask({ kind: 'nothing' });
			void run({ ...request, onNewBranch, expectedBranch: branch });
		},
		cancel() {
			registry.get(actionAtom).cancel?.();
		},
		async initialize() {
			const { cwd } = target();
			isInitializing = true;
			show();
			const result = await runAtomCommand(registry, vcs.init, { environmentId, input: { cwd } }, { reportFailure: false });
			isInitializing = false;
			show();
			if (result._tag !== 'Success' && !isAtomCommandInterrupted(result)) onProblem({ title: 'Git initialization failed', note: reasonOf(result) });
		},
		menu(isOpen) {
			if (isOpen) refresh();
			registry.set(wantsFiles, asking.kind === 'commit' || (isOpen && registry.get(statusAtom)?.hasWorkingTreeChanges === true));
		},
		refresh,
		openBranches() {
			registry.set(branchList, { typed: '', cursors: [undefined] });
			const at = registry.get(checkout);
			if (at !== null) void runAtomCommand(registry, vcs.refreshLocalStatusForPicker, { environmentId, input: { cwd: at.cwd } }, { reportFailure: false });
		},
		searchBranches(typed) {
			registry.set(branchList, { typed, cursors: [undefined] });
		},
		moreBranches() {
			const asked = registry.get(branchList);
			const next = registry.get(refsAtom)?.shown?.next;
			if (asked === null || next == null || asked.cursors.includes(next)) return;
			registry.set(branchList, { ...asked, cursors: [...asked.cursors, next] });
		},
		async pickBranch(name) {
			const { at, refs, root } = registry.get(facts);
			if (at === null || (picked !== null && !picked.isSettled)) return;
			const ref = refs?.shown?.refs.find((each) => each.name === name);
			const chosen = registry.get(choice);
			if (chosen !== null && makesWorktree(chosen)) {
				if (ref) choose({ ...chosen, branch: ref.name });
				return;
			}
			if (!ref) {
				await changeBranch(name, 'Failed to create and switch ref.', async () => {
					const made = await runAtomCommand(registry, vcs.createRef, { environmentId, input: { cwd: at.worktree ?? at.project, refName: name, switchRef: true } }, { reportFailure: false });
					return made._tag === 'Success' ? { branch: made.value.refName, worktree: at.worktree } : made;
				});
				return;
			}
			if (wouldInterrupt(ref)) return;
			const local = ref.isRemote ? deriveLocalBranchNameFromRemoteRef(ref.name, ref.remoteName) : ref.name;
			await changeBranch(local, 'Failed to switch ref.', async () => {
				let claimed = ref;
				if (ref.worktreePath) {
					// The list can be older than a checkout made elsewhere; only that folder knows.
					const read = await runAtomCommand(registry, vcs.readRefs, { environmentId, input: { cwd: ref.worktreePath, query: ref.name, refKind: 'local', limit: 1 } }, { reportFailure: false });
					const isThere = read._tag === 'Success' && read.value.refs.some((each) => each.name === ref.name && !each.isRemote && (each.current || each.worktreePath === ref.worktreePath));
					if (!isThere) claimed = { ...ref, worktreePath: null };
				}
				const next = branchTarget(claimed, at.project, root, at.worktree);
				if (next.nextWorktree !== at.worktree && at.hasSession && id !== undefined) await runAtomCommand(registry, commands.stopSession, { environmentId, input: { threadId: id } }, { reportFailure: false });
				if (next.isHeldElsewhere) return { branch: ref.name, worktree: next.nextWorktree };
				const switched = await runAtomCommand(registry, vcs.switchRef, { environmentId, input: { cwd: next.checkoutFolder, refName: ref.name } }, { reportFailure: false });
				return switched._tag === 'Success' ? { branch: switched.value.refName ?? local, worktree: next.nextWorktree } : switched;
			});
		},
		compareWith(baseRef, hideWhitespace) {
			registry.set(comparison, { baseRef, hideWhitespace });
		},
		pickWorkspace(kind) {
			const at = registry.get(place);
			const chosen = registry.get(choice);
			if (at === null || chosen === null) return;
			if (kind === 'previous' && at.previous !== null) choose({ mode: 'worktree', branch: at.previous.branch, worktree: at.previous.worktree, fromRemote: false });
			if (kind === 'worktree' && !makesWorktree(chosen)) {
				const settings = registry.get(server.configValueAtom(environmentId))?.settings;
				const own = subject.kind === 'new' && settings ? resolveProjectSettings(settings, ProjectId.make(subject.projectId)).settings : undefined;
				choose({ mode: 'worktree', branch: null, worktree: null, fromRemote: own?.newWorktreesStartFromOrigin ?? false });
			}
			if (kind === 'local' && makesWorktree(chosen)) choose({ mode: 'local', branch: null, worktree: null, fromRemote: false });
		},
		startFromRemote(isRemote) {
			const chosen = registry.get(choice);
			if (chosen !== null) choose({ ...chosen, fromRemote: isRemote });
		},
		settledStart() {
			return new Promise((resolve) => {
				let stop: (() => void) | undefined;
				let isDone = false;
				const finish = (view: NewPlaceView) => {
					isDone = true;
					clearTimeout(limit);
					stop?.();
					resolve(view);
				};
				const limit = setTimeout(() => finish(startOf(registry.get(facts))), START_WAIT);
				stop = registry.subscribe(facts, (known) => {
					const view = startOf(known);
					if (view.isKnown && !isDone) finish(view);
				}, { immediate: true });
				if (isDone) stop();
			});
		},
		close() {
			clearTimeout(doneTimer);
			for (const stop of stops) stop();
		},
	};
}
