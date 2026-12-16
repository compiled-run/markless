import * as v from 'valibot';
import type { ModelReply } from '../../lib/agent-answer.ts';
import { QuotesForAgent, type QuoteForAgent, VendorHistory } from '../../lib/agent-tools.ts';
import type { Conversation } from './model.ts';
import { listQuotes } from './tools/list-quotes.ts';
import { vendorHistory } from './tools/vendor-history.ts';

export function listedQuotes(conversation: Conversation): QuoteForAgent[] | undefined {
	const listing = outputsOf(conversation, listQuotes.name).at(-1);
	if (listing === undefined) return undefined;
	return v.parse(QuotesForAgent, listing);
}

export function readHistories(conversation: Conversation): VendorHistory[] {
	return outputsOf(conversation, vendorHistory.name).map((output) =>
		v.parse(VendorHistory, output),
	);
}

export function callTool(conversation: Conversation, tool: string, input: unknown): ModelReply {
	return callTools(conversation, tool, [input]);
}

export function callTools(conversation: Conversation, tool: string, inputs: unknown[]): ModelReply {
	const step = conversation.turns.length + 1;
	const calls = inputs.map((input, index) => ({ id: `call-${step}-${index + 1}`, tool, input }));
	return { kind: 'tools', calls };
}

export function answer(given: unknown): ModelReply {
	return { kind: 'answer', answer: given };
}

function outputsOf(conversation: Conversation, tool: string): unknown[] {
	const results = conversation.turns.flatMap((turn) => turn.results);
	return results.flatMap((result) => (result.tool === tool && result.ok ? [result.output] : []));
}
