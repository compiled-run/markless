import type { JobState } from '../jobs/jobs.ts';
import type { AgentRunRecord, AgentStep } from './runs.ts';

const decisionWords = {
	propose: 'Proposed a vendor',
	need_more_quotes: 'Asked for more quotes',
	escalate: 'Handed the job to a person',
} as const;

export function decisionText(run: AgentRunRecord | undefined): string {
	if (run === undefined) return '';
	return decisionWords[run.decision];
}

export function howDecided(run: AgentRunRecord | undefined): string {
	if (run === undefined) return '';
	if (run.guardrail === 'refused') {
		return `A guardrail refused the model's answer (${run.refusal}), so the fallback rule decided.`;
	}
	if (run.decidedBy === 'fallback rule') {
		return `The fallback rule decided, because ${run.fallbackBecause ?? 'the model gave no answer'}.`;
	}
	return `The model decided${confidenceText(run.confidence)}.`;
}

export function stepLines(run: AgentRunRecord | undefined): string[] {
	if (run === undefined) return [];
	return run.steps.map(stepLine);
}

export function confidenceText(confidence: number | null): string {
	if (confidence === null) return '';
	return `, ${Math.round(confidence * 100)}% sure`;
}

export function proposalWhy(
	reason: string | null,
	confidence: number | null,
	decidedBy: string | null,
): string {
	const decider = decidedBy === 'fallback rule' ? 'The fallback rule' : 'The agent';
	return `${decider} says${confidenceText(confidence)}: ${reason ?? 'no reason recorded'}`;
}

export function waitingOn(state: JobState): string {
	if (state === 'quoting') return 'Waiting on the agent';
	if (state === 'awaiting_approval') return 'Agent proposal waiting for you';
	return '';
}

const toolWords: Record<string, string> = {
	list_quotes: 'listed the quotes',
	vendor_history: "checked a vendor's history",
	job_details: 'read the job',
	job_timeline: "read the job's timeline",
};

function stepLine(step: AgentStep): string {
	const tool = toolWords[step.tool] ?? `used ${step.tool}`;
	const action = step.input === '{}' ? tool : `${tool} for ${step.input}`;
	if (!step.ok) return `Turn ${step.step}: ${action}, which answered with an error: ${step.result}`;
	return `Turn ${step.step}: ${action}.`;
}
