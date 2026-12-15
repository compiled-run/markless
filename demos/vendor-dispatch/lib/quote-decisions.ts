import * as v from 'valibot';
import { Assignment, Quote, type QuoteStatus } from './quotes.ts';
import { reach, readJson } from './read-json.ts';

export type QuoteOutcome = Exclude<QuoteStatus, 'pending'>;

const actor = 'user:dispatcher';

const routes = {
	approved: { path: 'approve', answer: Assignment },
	rejected: { path: 'reject', answer: Quote },
} as const satisfies Record<QuoteOutcome, { path: string; answer: v.GenericSchema }>;

export async function sendQuoteDecision(quoteId: number, outcome: QuoteOutcome): Promise<void> {
	const route = routes[outcome];
	const response = await reach(`/api/quotes/${quoteId}/${route.path}`, {
		method: 'POST',
		headers: { 'content-type': 'application/json' },
		body: JSON.stringify({ actor }),
	});
	await readJson(response, route.answer);
}
