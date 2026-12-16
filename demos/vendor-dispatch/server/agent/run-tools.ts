import type { ToolCall } from '../../lib/agent/answer.ts';
import type { Clock } from '../clock.ts';
import type { ToolResult } from './model.ts';
import type { Tool, ToolOutcome } from './tools/tool.ts';

export async function runTools(
	jobId: number,
	calls: ToolCall[],
	tools: Tool[],
	clock: Clock,
): Promise<ToolResult[]> {
	const results: ToolResult[] = [];
	for (const call of calls) {
		const outcome = await runTool(jobId, call, tools, clock);
		results.push({ callId: call.id, tool: call.tool, ...outcome });
	}
	return results;
}

async function runTool(
	jobId: number,
	call: ToolCall,
	tools: Tool[],
	clock: Clock,
): Promise<ToolOutcome> {
	const tool = tools.find((candidate) => candidate.name === call.tool);
	if (!tool) return { ok: false, error: `There is no tool called ${call.tool}` };
	return await tool.run(jobId, call.input, clock);
}
