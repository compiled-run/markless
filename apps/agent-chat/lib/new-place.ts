// Where a new thread will work: the project's folder, a worktree made for it, or one that is there already. After T3 Code's BranchToolbar.logic.ts (MIT).
import type { VcsRef } from '@t3tools/contracts';

export interface NewPlace {
	readonly mode: 'local' | 'worktree';
	/** The base of a new worktree, or the branch of the worktree picked; null is the default. */
	readonly branch: string | null;
	/** A worktree that is there already. */
	readonly worktree: string | null;
	/** A new worktree starts from the remote's copy of its base. */
	readonly fromRemote: boolean;
}

export interface PreviousWorktree {
	readonly branch: string | null;
	readonly worktree: string;
}

/** What the controls around the message box show; `isKnown` once it cannot change by itself any more. */
export interface NewPlaceView {
	readonly isKnown: boolean;
	/** Only a git repository can give a thread its own worktree. */
	readonly hasModes: boolean;
	readonly place: NewPlace;
	/** The branch the thread starts on or from; '' while there is none. */
	readonly base: string;
	readonly branchLabel: string;
	readonly previous: PreviousWorktree | null;
}

export const PROJECT_FOLDER: NewPlace = { mode: 'local', branch: null, worktree: null, fromRemote: false };
export const NOT_PICKED: NewPlace | null = null;
export const NO_PLACE: NewPlaceView = { isKnown: false, hasModes: false, place: PROJECT_FOLDER, base: '', branchLabel: '', previous: null };

export function makesWorktree(place: NewPlace): boolean {
	return place.mode === 'worktree' && place.worktree === null;
}

export function workspaceLabel(place: NewPlace): string {
	if (makesWorktree(place)) return 'New worktree';
	return place.worktree === null ? 'Current checkout' : 'Current worktree';
}

/** Only a listed branch qualifies: during a clone the status names one that does not exist yet. */
export function defaultBase(refs: readonly Pick<VcsRef, 'name' | 'isDefault' | 'current'>[]): string {
	return (refs.find((ref) => ref.isDefault) ?? refs.find((ref) => ref.current))?.name ?? '';
}

export function branchLabel(place: NewPlace, base: string, isRemote: boolean | null): string {
	if (base === '') return 'Select ref';
	if (!makesWorktree(place)) return base;
	return place.fromRemote && isRemote === false ? `From ${base} (remote)` : `From ${base}`;
}

/** The worktree the project's latest thread with one used, unless the new thread already has it. */
export function previousWorktree(
	threads: readonly { readonly branch: string | null; readonly worktreePath: string | null; readonly usedAt: number }[],
	current: string | null,
): PreviousWorktree | null {
	const [latest] = threads
		.filter((thread) => thread.worktreePath && thread.worktreePath !== current)
		.sort((a, b) => b.usedAt - a.usedAt);
	return latest ? { branch: latest.branch, worktree: latest.worktreePath! } : null;
}

/** Another project keeps the kind of place that was picked, not this project's branch and folder. */
export function placeElsewhere(place: NewPlace): NewPlace {
	return { ...PROJECT_FOLDER, mode: makesWorktree(place) ? 'worktree' : 'local', fromRemote: place.fromRemote };
}

export interface SendPlace {
	readonly branch: string | null;
	readonly worktree: string | null;
	readonly newWorktree: { readonly base: string; readonly fromRemote: boolean } | null;
}

/** What the server is asked for, or why it cannot be asked yet. */
export function sendPlace(view: NewPlaceView): SendPlace | { readonly refusal: string } {
	const { place, base, hasModes } = view;
	if (!hasModes) return { branch: null, worktree: null, newWorktree: null };
	if (!makesWorktree(place)) return { branch: place.worktree === null ? null : place.branch, worktree: place.worktree, newWorktree: null };
	if (base === '') return { refusal: 'Select a base branch before sending in New worktree mode.' };
	return { branch: base, worktree: null, newWorktree: { base, fromRemote: place.fromRemote } };
}
