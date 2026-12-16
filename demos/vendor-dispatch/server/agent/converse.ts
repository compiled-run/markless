import * as v from 'valibot';
import { Answer, ModelReply } from '../../lib/agent/answer.ts';
import type { Job } from '../../lib/jobs/jobs.ts';
import type { Site } from '../../lib/sites.ts';
import type { Clock } from '../clock.ts';
import { instruction, writeBrief } from './brief.ts';
import type { Conversation, Model } from './model.ts';
import { runTools } from './run-tools.ts';
import type { Tool } from './tools/tool.ts';

export type AgentDeps = { model: Model; clock: Clock; tools: Tool[] };

export type Ending =
	| { kind: 'answer'; answer: Answer; returned: unknown }
	| { kind: 'failure'; why: string; returned: unknown };

export type Conversed = { conversation: Conversation; ending: Ending; stepCount: number };

export const maxSteps = 6;

export const timeBudgetMs = 60_000;

export async function converse(job: Job, site: Site, deps: AgentDeps): Promise<Conversed> {
	const startedAt = deps.clock.now().getTime();
	const conversation: Conversation = { instruction, brief: writeBrief(job, site), turns: [] };

	for (let step = 1; step <= maxSteps; step += 1) {
		const ending = await takeStep(job.id, conversation, deps, startedAt);
		if (ending) return { conversation, ending, stepCount: step };
	}
	const why = `The model did not answer within ${maxSteps} steps`;
	return { conversation, ending: failure(why, null), stepCount: maxSteps };
}

async function takeStep(
	jobId: number,
	conversation: Conversation,
	deps: AgentDeps,
	startedAt: number,
): Promise<Ending | undefined> {
	const asked = await ask(deps.model, conversation);
	if (!asked.ok) return failure(asked.error, null);

	const returned = asked.reply;
	if (deps.clock.now().getTime() - startedAt > timeBudgetMs) {
		return failure(`The model took longer than ${timeBudgetMs / 1000} seconds`, returned);
	}

	const reply = v.safeParse(ModelReply, returned);
	if (!reply.success) return failure('The model reply was malformed', returned);
	if (reply.output.kind === 'answer') return readAnswer(reply.output.answer);

	const { calls } = reply.output;
	const results = await runTools(jobId, calls, deps.tools, deps.clock);
	conversation.turns.push({ calls, results });
	return undefined;
}

async function ask(model: Model, conversation: Conversation) {
	try {
		return { ok: true, reply: await model.next(conversation) } as const;
	} catch (error) {
		const message = error instanceof Error ? error.message : String(error);
		return { ok: false, error: `The model failed: ${message}` } as const;
	}
}

function readAnswer(returned: unknown): Ending {
	const answer = v.safeParse(Answer, returned);
	if (!answer.success) return failure('The answer did not match the answer schema', returned);
	return { kind: 'answer', answer: answer.output, returned };
}

function failure(why: string, returned: unknown): Ending {
	return { kind: 'failure', why, returned };
}
