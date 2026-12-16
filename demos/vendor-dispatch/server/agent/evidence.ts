import type { AgentRunEvidence, AgentStep } from '../../lib/agent-runs.ts';
import type { CandidateEvidence } from '../../lib/quotes.ts';
import type { QuoteCandidate } from '../vendors.ts';
import type { Conversed } from './converse.ts';
import type { Final } from './final.ts';
import type { Conversation } from './model.ts';

export const inputCharacters = 200;
export const resultCharacters = 400;
export const answerCharacters = 1_000;
export const candidatesKept = 20;

export type RunFacts = {
	model: string;
	conversed: Conversed;
	final: Final;
	candidates: QuoteCandidate[];
	restarts: number;
	startedAt: Date;
	finishedAt: Date;
};

export function runEvidence(facts: RunFacts): AgentRunEvidence {
	const { final, conversed } = facts;
	return {
		model: facts.model,
		decidedBy: final.decidedBy,
		fallbackBecause: final.fallbackBecause,
		guardrail: final.guardrail,
		refusal: final.refusal,
		decision: final.decision,
		quoteId: final.quoteId,
		vendorId: final.vendorId,
		reason: final.reason,
		confidence: final.confidence,
		answerAsReturned: answerText(conversed.ending.returned),
		candidates: facts.candidates.slice(0, candidatesKept).map(candidateFor(final.quoteId)),
		steps: stepsOf(conversed.conversation),
		stepCount: conversed.stepCount,
		restarts: facts.restarts,
		startedAt: facts.startedAt,
		elapsedMs: facts.finishedAt.getTime() - facts.startedAt.getTime(),
	};
}

export function bounded(value: unknown, characters: number): string {
	const text = asText(value).replaceAll('\u0000', '');
	if (text.length <= characters) return text;
	return `${text.slice(0, characters)}…`;
}

function stepsOf(conversation: Conversation): AgentStep[] {
	return conversation.turns.flatMap((turn, index) =>
		turn.calls.map((call, callIndex) => {
			const result = turn.results[callIndex];
			return {
				step: index + 1,
				tool: bounded(call.tool, inputCharacters),
				input: bounded(call.input, inputCharacters),
				ok: result.ok,
				result: bounded(result.ok ? result.output : result.error, resultCharacters),
			};
		}),
	);
}

function candidateFor(chosenQuoteId: number | null) {
	return (candidate: QuoteCandidate): CandidateEvidence => ({
		vendorId: candidate.vendorId,
		vendorName: candidate.vendorName,
		quoteId: candidate.quoteId,
		amountCents: candidate.amountCents,
		distanceKm: candidate.distanceKm,
		lostBecause: lostBecause(candidate, chosenQuoteId),
	});
}

function lostBecause(candidate: QuoteCandidate, chosenQuoteId: number | null): string | null {
	if (candidate.disqualifiedBecause !== null) return candidate.disqualifiedBecause;
	if (candidate.quoteId === chosenQuoteId) return null;
	return 'not proposed';
}

function answerText(returned: unknown): string | null {
	if (returned === null || returned === undefined) return null;
	return bounded(returned, answerCharacters);
}

function asText(value: unknown): string {
	if (typeof value === 'string') return value;
	try {
		return JSON.stringify(value) ?? String(value);
	} catch {
		return String(value);
	}
}
