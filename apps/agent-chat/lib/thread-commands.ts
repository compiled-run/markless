// Answers to what a thread waits for, and Stop. Each resolves to '' or what went wrong, in words for the reader.
import { buildPendingUserInputAnswers } from '@t3tools/client-runtime/state/pending-user-input';
import { runAtomCommand } from '@t3tools/client-runtime/state/runtime';
import { type ProviderApprovalDecision, RunId, RuntimeRequestId, ThreadId } from '@t3tools/contracts';
import type { QuestionDrafts, QuestionView } from './requests.ts';
import { connectedClient } from './t3-client.ts';

export async function answerApproval(origin: string, threadId: string, requestId: string, decision: ProviderApprovalDecision): Promise<string> {
	const { registry, commands, environmentId } = await connectedClient(origin);
	const result = await runAtomCommand(registry, commands.respondToApproval, {
		environmentId,
		input: { threadId: ThreadId.make(threadId), requestId: RuntimeRequestId.make(requestId), decision },
	});
	return result._tag === 'Success' ? '' : 'Failed to submit approval decision.';
}

export async function answerQuestions(origin: string, threadId: string, request: QuestionView, drafts: QuestionDrafts): Promise<string> {
	const answers = buildPendingUserInputAnswers(request.questions, drafts);
	if (answers === null) return 'A question still needs an answer.';
	const { registry, commands, environmentId } = await connectedClient(origin);
	const result = await runAtomCommand(registry, commands.respondToUserInput, {
		environmentId,
		input: { threadId: ThreadId.make(threadId), requestId: RuntimeRequestId.make(request.id), answers },
	});
	return result._tag === 'Success' ? '' : 'Failed to submit user input.';
}

export async function dismissQuestion(origin: string, threadId: string, requestId: string): Promise<string> {
	const { registry, commands, environmentId } = await connectedClient(origin);
	const result = await runAtomCommand(registry, commands.dismissUserInput, {
		environmentId,
		input: { threadId: ThreadId.make(threadId), requestId: RuntimeRequestId.make(requestId) },
	});
	return result._tag === 'Success' ? '' : 'Failed to dismiss the question.';
}

export async function cancelSetup(origin: string, threadId: string): Promise<string> {
	const { registry, vcs, environmentId } = await connectedClient(origin);
	const result = await runAtomCommand(registry, vcs.cancelWorktreeSetup, { environmentId, input: { threadId: ThreadId.make(threadId) } }, { reportFailure: false });
	return result._tag === 'Success' ? '' : 'Could not cancel the worktree setup.';
}

export async function retrySetup(origin: string, threadId: string, runId: string): Promise<string> {
	const { registry, commands, environmentId } = await connectedClient(origin);
	const result = await runAtomCommand(registry, commands.retryWorkspacePreparation, { environmentId, input: { threadId: ThreadId.make(threadId), runId: RunId.make(runId) } }, { reportFailure: false });
	return result._tag === 'Success' ? '' : 'Could not set up the worktree again.';
}

export async function stopTurn(origin: string, threadId: string): Promise<string> {
	const { registry, commands, environmentId } = await connectedClient(origin);
	const result = await runAtomCommand(registry, commands.interruptTurn, { environmentId, input: { threadId: ThreadId.make(threadId) } });
	return result._tag === 'Success' ? '' : 'Failed to stop the turn.';
}
