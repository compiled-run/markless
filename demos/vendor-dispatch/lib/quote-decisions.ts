import * as v from 'valibot';
import { Assignment, Quote, type QuoteStatus } from './quotes.ts';
import { readJson } from './read-json.ts';

export type QuoteOutcome = Exclude<QuoteStatus, 'pending'>;

export type QuoteDecision = {
	readonly quoteId: number;
	readonly outcome: QuoteOutcome;
};

export const actor = 'user:dispatcher';

const routes = {
	approved: { path: 'approve', answer: Assignment },
	rejected: { path: 'reject', answer: Quote },
} as const satisfies Record<QuoteOutcome, { path: string; answer: v.GenericSchema }>;

export function decisionPath(quoteId: number, outcome: QuoteOutcome): string {
	return `/api/quotes/${quoteId}/${routes[outcome].path}`;
}

export async function sendQuoteDecision(decision: QuoteDecision): Promise<void> {
	const response = await fetch(decisionPath(decision.quoteId, decision.outcome), {
		method: 'POST',
		headers: { 'content-type': 'application/json' },
		body: JSON.stringify({ actor }),
	}).catch(() => {
		throw new Error('the server could not be reached');
	});
	await readJson(response, routes[decision.outcome].answer);
}
