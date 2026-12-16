import type { Conversation, ToolResult, Turn } from './model.ts';
import type { Tool } from './tools/tool.ts';

export function messagesFor(conversation: Conversation) {
	return [
		{ role: 'system', content: conversation.instruction },
		{ role: 'user', content: conversation.brief },
		...conversation.turns.flatMap(turnMessages),
	];
}

export function toolsFor(tools: Tool[]) {
	return tools.map((tool) => ({
		type: 'function',
		function: { name: tool.name, description: tool.description, parameters: tool.parameters },
	}));
}

function turnMessages(turn: Turn) {
	const asked = {
		role: 'assistant',
		content: null,
		tool_calls: turn.calls.map((call) => ({
			id: call.id,
			type: 'function',
			function: { name: call.tool, arguments: JSON.stringify(call.input ?? {}) },
		})),
	};
	return [asked, ...turn.results.map(resultMessage)];
}

function resultMessage(result: ToolResult) {
	const content = result.ok ? result.output : { error: result.error };
	return { role: 'tool', tool_call_id: result.callId, content: JSON.stringify(content) };
}
