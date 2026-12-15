import * as v from 'valibot';
import { jobStateLabels } from './job-states.ts';
import type { JobEvent } from './jobs.ts';
import { type CandidateEvidence, DecisionEvidence } from './quotes.ts';

const TransitionEvidence = v.object({ quoteId: v.number() });

export function eventTitle(event: JobEvent): string {
	if (event.kind === 'agent_decision') return 'Agent decision';
	if (event.kind === 'note') return 'Note';
	return 'State change';
}

export function movedText(event: JobEvent): string {
	if (event.fromState === null || event.toState === null) return '';
	const moved = `${jobStateLabels[event.fromState]} to ${jobStateLabels[event.toState]}`;
	const evidence = v.safeParse(TransitionEvidence, event.evidence);
	if (!evidence.success) return moved;
	return `${moved}, for quote ${evidence.output.quoteId}`;
}

export function decisionReason(event: JobEvent): string {
	const evidence = v.safeParse(DecisionEvidence, event.evidence);
	if (!evidence.success) return '';
	return evidence.output.reason;
}

export function decisionCandidates(event: JobEvent): CandidateEvidence[] {
	const evidence = v.safeParse(DecisionEvidence, event.evidence);
	if (!evidence.success) return [];
	return evidence.output.candidates;
}
