import * as v from 'valibot';
import { formatDistance, formatMoney } from '../format.ts';
import { jobStateLabels } from './states.ts';
import type { JobEvent } from './jobs.ts';
import { type CandidateEvidence, DecisionEvidence } from '../quotes/quotes.ts';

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

export function reasonOf(event: JobEvent): string {
	const evidence = v.safeParse(DecisionEvidence, event.evidence);
	if (!evidence.success) return '';
	return evidence.output.reason;
}

export function candidateLines(event: JobEvent): string[] {
	const evidence = v.safeParse(DecisionEvidence, event.evidence);
	if (!evidence.success) return [];
	return evidence.output.candidates.map(candidateLine);
}

function candidateLine(candidate: CandidateEvidence): string {
	const price = formatMoney(candidate.amountCents);
	const distance = formatDistance(candidate.distanceKm);
	const outcome = candidate.lostBecause ?? 'chosen';
	return `${candidate.vendorName}, ${price}, ${distance}: ${outcome}`;
}
