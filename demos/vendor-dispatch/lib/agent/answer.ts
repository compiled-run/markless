import * as v from 'valibot';
import { LinesOfText } from '../fields.ts';

export const agentDecisions = ['propose', 'need_more_quotes', 'escalate'] as const;

export const maxCallsPerStep = 4;

export const Answer = v.pipe(
	v.strictObject({
		decision: v.picklist(agentDecisions),
		quoteId: v.optional(v.pipe(v.number(), v.safeInteger(), v.minValue(1))),
		reason: v.pipe(v.string(), v.trim(), v.nonEmpty(), v.maxLength(500), LinesOfText),
		confidence: v.pipe(v.number(), v.minValue(0), v.maxValue(1)),
	}),
	v.check(
		(answer) => answer.decision !== 'propose' || answer.quoteId !== undefined,
		'A proposal names the quote it proposes',
	),
);

export const ToolCall = v.object({
	id: v.pipe(v.string(), v.nonEmpty(), v.maxLength(100)),
	tool: v.pipe(v.string(), v.nonEmpty(), v.maxLength(100)),
	input: v.unknown(),
});

export const ModelReply = v.variant('kind', [
	v.object({
		kind: v.literal('tools'),
		calls: v.pipe(v.array(ToolCall), v.minLength(1), v.maxLength(maxCallsPerStep)),
	}),
	v.object({
		kind: v.literal('answer'),
		answer: v.unknown(),
	}),
]);

export type AgentDecision = (typeof agentDecisions)[number];
export type Answer = v.InferOutput<typeof Answer>;
export type ToolCall = v.InferOutput<typeof ToolCall>;
export type ModelReply = v.InferOutput<typeof ModelReply>;
