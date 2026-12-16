import type { ToolCall } from '../../lib/agent/answer.ts';

export type ToolResult =
	| { callId: string; tool: string; ok: true; output: unknown }
	| { callId: string; tool: string; ok: false; error: string };

export type Turn = { calls: ToolCall[]; results: ToolResult[] };

export type Conversation = {
	instruction: string;
	brief: string;
	turns: Turn[];
};

export type Model = {
	name: string;
	next(conversation: Conversation): Promise<unknown>;
};
