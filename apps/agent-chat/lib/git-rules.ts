// Which git action a checkout offers and why it cannot. After T3 Code's apps/web GitActionsControl.logic.ts and BranchToolbar.logic.ts (MIT).
import type { GitStackedAction, ReviewDiffPreviewSource, VcsRef, VcsStatusResult } from '@t3tools/contracts';
import { changeRequestTerminologyFor, type DefaultBranchConfirmableAction, type VcsActionState } from '@t3tools/client-runtime/state/vcs';
import { refSearchMatches, sanitizeNewRefName } from '@t3tools/shared/git';
import { workspaceRelativeFilePath } from '@t3tools/shared/path';

export type GitIcon = 'commit' | 'push' | 'pull' | 'request' | 'info';

/** `hint` does nothing but say why. */
export type QuickAction =
	| { readonly kind: 'run'; readonly label: string; readonly icon: GitIcon; readonly action: GitStackedAction }
	| { readonly kind: 'pull' | 'publish'; readonly label: string; readonly icon: GitIcon }
	| { readonly kind: 'hint'; readonly label: string; readonly icon: GitIcon; readonly hint: string };

export interface GitMenuItem {
	readonly id: 'commit' | 'push' | 'request' | 'publish';
	readonly label: string;
	readonly icon: GitIcon;
	/** Why it cannot be picked; '' when it can. */
	readonly reason: string;
}

const RUN_ICONS: Readonly<Record<GitStackedAction, GitIcon>> = { commit: 'commit', push: 'push', commit_push: 'push', create_pr: 'request', commit_push_pr: 'request' };
const run = (label: string, action: GitStackedAction): QuickAction => ({ kind: 'run', label, action, icon: RUN_ICONS[action] });
const hint = (label: 'Commit' | 'Push' | 'Sync ref', text: string): QuickAction => ({
	kind: 'hint',
	label,
	hint: text,
	icon: label === 'Commit' ? 'commit' : label === 'Push' ? 'push' : 'info',
});

const aheadOfDefault = (status: VcsStatusResult) => status.aheadOfDefaultCount ?? status.aheadCount;

export function quickAction(status: VcsStatusResult | null, isBusy: boolean): QuickAction {
	if (isBusy) return hint('Commit', 'Git action in progress.');
	if (!status) return hint('Commit', 'Git status is unavailable.');
	const { shortLabel, singular } = changeRequestTerminologyFor(status);
	const hasOpenRequest = status.pr?.state === 'open';
	const isAhead = status.aheadCount > 0;
	const isBehind = status.behindCount > 0;
	const createRequest = run(`Push & create ${shortLabel}`, 'create_pr');
	if (status.refName === null) return hint('Commit', `Create and checkout a ref before pushing or opening a ${singular}.`);
	if (status.hasWorkingTreeChanges) {
		if (isBehind || (!status.hasUpstream && !status.hasPrimaryRemote)) return run('Commit', 'commit');
		if (hasOpenRequest || status.isDefaultRef) return run('Commit & push', 'commit_push');
		return run(`Commit, push & ${shortLabel}`, 'commit_push_pr');
	}
	if (!status.hasUpstream) {
		if (!status.hasPrimaryRemote) return { kind: 'publish', label: 'Publish repository', icon: 'push' };
		if (!isAhead) return hasOpenRequest ? hint('Commit', 'Branch is up to date. No action needed.') : hint('Push', 'No local commits to push.');
		return hasOpenRequest || status.isDefaultRef ? run('Push', 'push') : createRequest;
	}
	if (isAhead && isBehind) return hint('Sync ref', 'Branch has diverged from upstream. Rebase/merge first.');
	if (isBehind) return { kind: 'pull', label: 'Pull', icon: 'pull' };
	if (isAhead) return hasOpenRequest || status.isDefaultRef ? run('Push', 'push') : createRequest;
	if (!hasOpenRequest && !status.isDefaultRef && aheadOfDefault(status) > 0) return run(`Create ${shortLabel}`, 'create_pr');
	return hint('Commit', 'Branch is up to date. No action needed.');
}

function commitRefusal(status: VcsStatusResult): string {
	return status.hasWorkingTreeChanges ? '' : 'Worktree is clean. Make changes before committing.';
}

function pushRefusal(status: VcsStatusResult): string {
	if (status.refName === null) return 'Detached HEAD: check out a branch before pushing.';
	if (status.behindCount > 0) return 'Branch is behind upstream. Pull/rebase before pushing.';
	if (status.aheadCount === 0) return 'No local commits to push.';
	return '';
}

function requestRefusal(status: VcsStatusResult, singular: string): string {
	if (status.refName === null) return `Detached HEAD: check out a branch before creating a ${singular}.`;
	if (aheadOfDefault(status) <= 0) return `No local commits to include in a ${singular}.`;
	if (status.behindCount > 0) return `Branch is behind upstream. Pull/rebase before creating a ${singular}.`;
	return '';
}

export const NO_WRITING = 'This connection cannot change source control.';

export function gitMenu(status: VcsStatusResult | null, isBusy: boolean, mayWrite = true): GitMenuItem[] {
	if (!status) return [];
	const { shortLabel, singular } = changeRequestTerminologyFor(status);
	const item = (id: GitMenuItem['id'], label: string, icon: GitIcon, reason: string): GitMenuItem => ({ id, label, icon, reason: !mayWrite ? NO_WRITING : isBusy ? 'Git action in progress.' : reason });
	const commit = item('commit', 'Commit', 'commit', commitRefusal(status));
	if (!status.hasPrimaryRemote) return status.isRepo ? [commit, item('publish', 'Publish repository...', 'push', '')] : [commit];
	const push = item('push', 'Push', 'push', pushRefusal(status));
	if (status.pr?.state === 'open') return [commit, push];
	return [commit, push, item('request', `Create ${shortLabel}`, 'request', requestRefusal(status, singular))];
}

/** What the menu says under its rows. */
export function gitNotice(status: VcsStatusResult | null, failure: string): string {
	if (failure) return failure;
	if (!status) return '';
	if (status.refName === null) return `Detached HEAD: create and check out a branch to enable push and ${changeRequestTerminologyFor(status).singular} actions.`;
	return !status.hasWorkingTreeChanges && status.behindCount > 0 && status.aheadCount === 0 ? 'Behind upstream. Pull/rebase first.' : '';
}

export interface DefaultBranchQuestion {
	readonly title: string;
	readonly description: string;
	readonly continueLabel: string;
	/** Why a feature branch cannot be made for this; '' when it can. */
	readonly refusal: string;
}

export function defaultBranchQuestion(action: DefaultBranchConfirmableAction, branch: string, includesCommit: boolean, status: VcsStatusResult | null): DefaultBranchQuestion {
	const { shortLabel, singular } = changeRequestTerminologyFor(status);
	const isPush = action === 'push' || action === 'commit_push';
	const name = isPush ? (includesCommit ? 'Commit & push' : 'Push') : `${includesCommit ? 'Commit, push' : 'Push'} & create ${shortLabel}`;
	const work = isPush
		? includesCommit
			? 'commit and push changes'
			: 'push local commits'
		: includesCommit
			? `commit, push, and create a ${singular}`
			: `push local commits and create a ${singular}`;
	const refusal = !(status?.hasWorkingTreeChanges ?? true)
		? `There are no changes to commit, so a feature branch can't be named. Create a branch yourself or continue on ${branch}.`
		: action === 'push' || action === 'create_pr'
			? `This action doesn't commit your changes, so a feature branch can't be named. Create a branch yourself or continue on ${branch}.`
			: '';
	return {
		title: `${name} ${isPush ? 'to' : 'from'} default ref?`,
		description: `This action will ${work} on "${branch}". You can continue on this ref or create a feature ref and run the same action there.`,
		continueLabel: isPush ? `${name} to ${branch}` : name,
		refusal,
	};
}

export interface RunningAction {
	readonly label: string;
	readonly output: string;
	readonly startedAt: number;
	readonly canCancel: boolean;
}

export function runningAction(state: VcsActionState): RunningAction | null {
	if (!state.isRunning || (state.operation !== 'run_change_request' && state.operation !== 'pull')) return null;
	const isPull = state.operation === 'pull';
	const label = state.currentLabel?.trim() ?? '';
	return {
		label: label && label !== 'Running source control action' ? label : isPull ? 'Pulling latest changes...' : 'Starting source control action...',
		output: isPull ? '' : (state.lastOutputLine?.trim() ?? ''),
		startedAt: (isPull ? null : state.hookStartedAtMs) ?? state.phaseStartedAtMs ?? 0,
		canCancel: state.cancel !== undefined,
	};
}

export function elapsed(startedAt: number, now: number): string {
	const seconds = Math.max(0, Math.floor((now - startedAt) / 1000));
	return seconds < 60 ? `${seconds}s` : `${Math.floor(seconds / 60)}m ${seconds % 60}s`;
}

export function elapsedShort(startedAt: number, now: number): string {
	const minutes = Math.floor(Math.max(0, now - startedAt) / 60_000);
	if (minutes < 1) return elapsed(startedAt, now);
	return minutes < 60 ? `${minutes}m` : `${Math.floor(minutes / 60)}h ${minutes % 60}m`;
}

export interface ChangesTotals {
	readonly additions: number;
	readonly deletions: number;
	/** What the counts compare with. */
	readonly note: string;
}

/** The Changes panel's own comparison wins when it is known, so the row and the panel agree. */
export function changesTotals(status: VcsStatusResult | null, preview: ReviewDiffPreviewSource | null): ChangesTotals {
	const against = (base: string | null) => (base === null ? 'Uncommitted' : `vs ${base}`);
	if (preview?.files) {
		const sum = (of: 'additions' | 'deletions') => preview.files!.reduce((total, file) => total + file[of], 0);
		return { additions: sum('additions'), deletions: sum('deletions'), note: against(preview.baseRef) };
	}
	if (!status) return { additions: 0, deletions: 0, note: '' };
	const branch = status.branchChanges;
	const tree = { ...status.workingTree, baseRef: null };
	const hasLines = (each: { readonly insertions: number; readonly deletions: number }) => each.insertions > 0 || each.deletions > 0;
	const chosen = branch && (hasLines(branch) || !hasLines(tree)) ? branch : tree;
	return { additions: chosen.insertions, deletions: chosen.deletions, note: against(chosen.baseRef) };
}

export interface BranchRow {
	readonly name: string;
	readonly kind: 'branch' | 'create';
	readonly badge: string;
	readonly isBlocked: boolean;
}

function badgeOf(ref: VcsRef, projectFolder: string): string {
	if (ref.current) return 'current';
	if (ref.worktreePath && ref.worktreePath !== projectFolder) return 'worktree';
	if (ref.isRemote) return 'remote';
	return ref.isDefault ? 'default' : '';
}

/** What the branch picker lists for what is typed; a name nobody has can be created. */
export function branchRows(refs: readonly VcsRef[], typed: string, projectFolder: string, isBlocked: (ref: VcsRef) => boolean, mayCreate = true): BranchRow[] {
	const query = typed.trim();
	const name = sanitizeNewRefName(query);
	const shown = query === '' ? refs : refs.filter((ref) => refSearchMatches(ref.name, query) || refSearchMatches(ref.name, name));
	const rows = shown.map((ref): BranchRow => ({ name: ref.name, kind: 'branch', badge: badgeOf(ref, projectFolder), isBlocked: isBlocked(ref) }));
	return !mayCreate || name === '' || refs.some((ref) => ref.name === name) ? rows : [...rows, { name, kind: 'create', badge: '', isBlocked: false }];
}

export interface BranchTarget {
	readonly checkoutFolder: string;
	/** The worktree the thread works in afterwards; null is the project's own folder. */
	readonly nextWorktree: string | null;
	/** The branch is already checked out there, so the thread only moves. */
	readonly isHeldElsewhere: boolean;
}

/** `projectRoot` is '' until the project's own checkout is known. */
export function branchTarget(ref: Pick<VcsRef, 'isDefault' | 'worktreePath'>, projectFolder: string, projectRoot: string, worktree: string | null): BranchTarget {
	if (ref.worktreePath) {
		const isProject = projectRoot === '' ? workspaceRelativeFilePath(projectFolder, ref.worktreePath) !== null : workspaceRelativeFilePath(projectRoot, ref.worktreePath) === '.';
		const nextWorktree = isProject ? null : ref.worktreePath;
		return { checkoutFolder: ref.worktreePath, nextWorktree, isHeldElsewhere: nextWorktree !== worktree };
	}
	const nextWorktree = worktree !== null && ref.isDefault ? null : worktree;
	return { checkoutFolder: nextWorktree ?? projectFolder, nextWorktree, isHeldElsewhere: false };
}
