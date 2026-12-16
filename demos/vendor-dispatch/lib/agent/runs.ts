import * as v from 'valibot';
import { agentDecisions } from './answer.ts';
import { Timestamp } from '../fields.ts';
import { CandidateEvidence } from '../quotes/quotes.ts';
import { Task } from '../tasks/tasks.ts';

export const dispatchAgent = 'dispatch_agent';

export const agentFollowUp = 'agent_follow_up';

export const AgentTaskPayload = v.object({ jobId: v.number() });

export const AgentRunQueued = v.object({ taskId: v.number() });

export const AgentStep = v.object({
	step: v.number(),
	tool: v.string(),
	input: v.string(),
	ok: v.boolean(),
	result: v.string(),
});

export const AgentRunEvidence = v.object({
	model: v.string(),
	decidedBy: v.picklist(['model', 'fallback rule']),
	fallbackBecause: v.nullable(v.string()),
	guardrail: v.picklist(['passed', 'refused', 'not reached']),
	refusal: v.nullable(v.string()),
	decision: v.picklist(agentDecisions),
	quoteId: v.nullable(v.number()),
	vendorId: v.nullable(v.number()),
	reason: v.string(),
	confidence: v.nullable(v.number()),
	answerAsReturned: v.nullable(v.string()),
	candidates: v.array(CandidateEvidence),
	steps: v.array(AgentStep),
	stepCount: v.number(),
	restarts: v.number(),
	startedAt: Timestamp,
	elapsedMs: v.number(),
});

export const AgentRunRecord = v.object({
	eventId: v.number(),
	recordedAt: Timestamp,
	...AgentRunEvidence.entries,
});

export const AgentRunList = v.object({ runs: v.array(AgentRunRecord) });

export const AgentProposal = v.object({
	jobId: v.number(),
	title: v.string(),
	siteName: v.string(),
	quoteId: v.number(),
	vendorName: v.string(),
	amountCents: v.number(),
	reason: v.nullable(v.string()),
	confidence: v.nullable(v.number()),
	decidedBy: v.nullable(v.string()),
	proposedAt: Timestamp,
});

export const AgentProposalList = v.object({ proposals: v.array(AgentProposal) });

export const AgentTaskList = v.object({
	pending: v.array(Task),
	failed: v.array(Task),
});

export type AgentStep = v.InferOutput<typeof AgentStep>;
export type AgentRunEvidence = v.InferInput<typeof AgentRunEvidence>;
export type AgentRunRecord = v.InferOutput<typeof AgentRunRecord>;
export type AgentRunList = v.InferOutput<typeof AgentRunList>;
export type AgentProposal = v.InferOutput<typeof AgentProposal>;
export type AgentProposalList = v.InferOutput<typeof AgentProposalList>;
export type AgentTaskList = v.InferOutput<typeof AgentTaskList>;
