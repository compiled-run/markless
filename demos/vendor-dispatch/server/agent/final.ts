import type { AgentDecision, Answer } from '../../lib/agent/answer.ts';
import type { Job } from '../../lib/jobs/jobs.ts';
import { decide } from './agent.ts';
import type { QuoteCandidate } from '../vendors.ts';
import type { Ending } from './converse.ts';

export type Final = {
	decision: AgentDecision;
	quoteId: number | null;
	vendorId: number | null;
	reason: string;
	confidence: number | null;
	decidedBy: 'model' | 'fallback rule';
	fallbackBecause: string | null;
	guardrail: 'passed' | 'refused' | 'not reached';
	refusal: string | null;
};

export function finalDecision(job: Job, ending: Ending, candidates: QuoteCandidate[]): Final {
	if (ending.kind === 'failure') {
		return { ...ruleDecision(job, candidates, ending.why), guardrail: 'not reached' };
	}
	const refusal = guardrailRefusal(ending.answer, candidates);
	if (refusal !== null) {
		return { ...ruleDecision(job, candidates, refusal), guardrail: 'refused', refusal };
	}
	return modelDecision(ending.answer, candidates);
}

function guardrailRefusal(answer: Answer, candidates: QuoteCandidate[]): string | null {
	if (answer.decision !== 'propose') return null;

	const proposed = candidates.find((candidate) => candidate.quoteId === answer.quoteId);
	if (!proposed) return `Quote ${answer.quoteId} is not a pending quote on this job`;
	const because = proposed.disqualifiedBecause;
	if (because !== null) return `Quote ${answer.quoteId} is from an ineligible vendor: ${because}`;
	return null;
}

function modelDecision(answer: Answer, candidates: QuoteCandidate[]): Final {
	const proposed = candidates.find(
		(candidate) => answer.decision === 'propose' && candidate.quoteId === answer.quoteId,
	);
	return {
		decision: answer.decision,
		quoteId: proposed?.quoteId ?? null,
		vendorId: proposed?.vendorId ?? null,
		reason: answer.reason,
		confidence: answer.confidence,
		decidedBy: 'model',
		fallbackBecause: null,
		guardrail: 'passed',
		refusal: null,
	};
}

function ruleDecision(job: Job, candidates: QuoteCandidate[], because: string) {
	const rule = decide(job, candidates);
	return {
		decision: rule.quoteId === null ? 'need_more_quotes' : 'propose',
		quoteId: rule.quoteId,
		vendorId: rule.vendorId,
		reason: rule.reason,
		confidence: null,
		decidedBy: 'fallback rule',
		fallbackBecause: because,
		refusal: null,
	} as const;
}
