import type { AgentRun } from '../quotes/quotes.ts';

export function agentOutcome(run: AgentRun): string {
	if (!run.recorded) return `The agent decided the same as last time: ${run.reason}.`;
	return `The agent decided: ${run.reason}.`;
}
