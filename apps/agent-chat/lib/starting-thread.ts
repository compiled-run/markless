// A thread as this page knows it while the server is still making it, so that it opens with the press that sends its first message.
import { EMPTY_ENVIRONMENT_THREAD_STATE, type EnvironmentThreadState } from '@t3tools/client-runtime/state/threads';
import { DEFAULT_PROVIDER_INTERACTION_MODE, type ModelSelection, type OrchestrationV2ThreadProjection, type ProjectId, type RuntimeMode, type ThreadId } from '@t3tools/contracts';
import * as DateTime from 'effect/DateTime';
import * as Option from 'effect/Option';

export interface StartingThread {
	readonly id: ThreadId;
	readonly projectId: ProjectId;
	readonly title: string;
	readonly modelSelection: ModelSelection;
	readonly access: RuntimeMode;
	readonly branch: string | null;
	readonly worktree: string | null;
	readonly at: number;
}

function startingProjection({ id, projectId, title, modelSelection, access, branch, worktree, at }: StartingThread): OrchestrationV2ThreadProjection {
	const now = DateTime.makeUnsafe(at);
	return {
		thread: {
			createdBy: 'user',
			creationSource: 'web',
			id,
			projectId,
			title,
			providerInstanceId: modelSelection.instanceId,
			modelSelection,
			runtimeMode: access,
			interactionMode: DEFAULT_PROVIDER_INTERACTION_MODE,
			branch,
			worktreePath: worktree,
			activeProviderThreadId: null,
			lineage: { rootThreadId: id, parentThreadId: null, relationshipToParent: null },
			forkedFrom: null,
			createdAt: now,
			updatedAt: now,
			archivedAt: null,
			settledOverride: null,
			settledAt: null,
			lastVisitedAt: now,
			deletedAt: null,
		},
		runs: [],
		attempts: [],
		nodes: [],
		subagents: [],
		providerSessions: [],
		providerThreads: [],
		providerTurns: [],
		runtimeRequests: [],
		messages: [],
		plans: [],
		turnItems: [],
		checkpointScopes: [],
		checkpoints: [],
		contextHandoffs: [],
		contextTransfers: [],
		visibleTurnItems: [],
		updatedAt: now,
	};
}

export function startingState(thread: StartingThread): EnvironmentThreadState {
	return { ...EMPTY_ENVIRONMENT_THREAD_STATE, status: 'live', data: Option.some(startingProjection(thread)) };
}

/** The server has nothing to show for the thread yet, and nothing against it either. */
export function isStillStarting(state: EnvironmentThreadState): boolean {
	return Option.isNone(state.data) && Option.isNone(state.error) && state.status !== 'deleted';
}
