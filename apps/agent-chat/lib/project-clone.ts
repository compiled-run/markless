// A project whose repository is still being cloned: how far it is, and stopping, retrying or removing it. After T3 Code's useProjectCloneBanner.tsx (MIT).
import { projectCloneProgressSummary } from '@t3tools/client-runtime/contract-labels';
import { thrownErrorMessage } from '@t3tools/client-runtime/errors';
import { isAtomCommandInterrupted, runAtomCommand, selectEnvironmentQueryData, squashAtomCommandFailure } from '@t3tools/client-runtime/state/runtime';
import { projectCloneDisplayName, type ProjectCloneSnapshot, ProjectId } from '@t3tools/contracts';
import * as Option from 'effect/Option';
import type { Problem } from './add-project.ts';
import { connectedClient } from './t3-client.ts';

export type CloneAction = 'cancel' | 'retry' | 'remove';

export interface CloneView {
	readonly phase: 'none' | 'running' | 'cancelled' | 'failed';
	readonly title: string;
	readonly note: string;
}

export const NO_CLONE: CloneView = { phase: 'none', title: '', note: '' };

const FAILED: Readonly<Record<CloneAction, string>> = { cancel: 'Failed to cancel clone', retry: 'Failed to retry clone', remove: 'Failed to remove project' };
const REMOVAL_WAIT = 3_000;

export function cloneViewOf(clone: ProjectCloneSnapshot | undefined): CloneView {
	if (clone === undefined || clone.phase === 'done') return NO_CLONE;
	const name = projectCloneDisplayName(clone);
	if (clone.phase === 'running') return { phase: 'running', title: `Cloning ${name}`, note: projectCloneProgressSummary(clone) };
	if (clone.phase === 'cancelled') return { phase: 'cancelled', title: `Cancelled cloning ${name}`, note: 'Retry to bring in the repository.' };
	return { phase: 'failed', title: `Failed to clone ${name}`, note: clone.error ?? '' };
}

export function watchClone(origin: string, projectId: string, onView: (view: CloneView) => void): () => void {
	let stop = () => {};
	let isOver = false;
	void connectedClient(origin).then(({ registry, sourceControl, environmentId }) => {
		if (isOver) return;
		const clones = sourceControl.projectClones({ environmentId, input: {} });
		let shown = '';
		const tell = () => {
			const view = cloneViewOf(selectEnvironmentQueryData(registry.get(clones))?.find((clone) => clone.projectId === projectId));
			const said = JSON.stringify(view);
			if (said === shown) return;
			shown = said;
			onView(view);
		};
		stop = registry.subscribe(clones, tell);
		tell();
	});
	return () => {
		isOver = true;
		stop();
	};
}

/** What went wrong, or nothing. A removed project is gone from the lists before this answers. */
export async function actOnClone(origin: string, project: string, action: CloneAction): Promise<Problem | undefined> {
	const { registry, shell, sourceControl, projects, environmentId } = await connectedClient(origin);
	const projectId = ProjectId.make(project);
	const asked = { environmentId, input: { projectId } };
	const result =
		action === 'remove'
			? await runAtomCommand(registry, projects.delete, asked, { reportFailure: false })
			: await runAtomCommand(registry, action === 'cancel' ? sourceControl.cancelProjectClone : sourceControl.retryProjectClone, asked, { reportFailure: false });
	if (result._tag !== 'Success') return isAtomCommandInterrupted(result) ? undefined : { title: FAILED[action], note: thrownErrorMessage(squashAtomCommandFailure(result)) ?? 'An error occurred.' };
	if (action !== 'remove') return undefined;
	const state = shell.stateValueAtom(environmentId);
	const isGone = () => !Option.getOrUndefined(registry.get(state).snapshot)?.projects.some((each) => each.id === projectId);
	await new Promise<void>((resolve) => {
		const stop = registry.subscribe(state, () => isGone() && done());
		const patience = setTimeout(() => done(), REMOVAL_WAIT);
		const done = () => {
			clearTimeout(patience);
			stop();
			resolve();
		};
		if (isGone()) done();
	});
	return undefined;
}
