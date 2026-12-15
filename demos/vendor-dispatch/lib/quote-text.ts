import { errorReason } from './error-text.ts';
import type { QuoteDecision } from './quote-decisions.ts';
import type { QuoteStatus } from './quotes.ts';

export const quoteStatusLabels = {
	pending: 'Pending',
	approved: 'Approved',
	rejected: 'Rejected',
} as const satisfies Record<QuoteStatus, string>;

const verbs = { approved: 'approve', rejected: 'reject' } as const;

export function decidedText(decision: QuoteDecision, vendorName: string): string {
	return `${quoteStatusLabels[decision.outcome]} the quote from ${vendorName}.`;
}

export function undoneText(decision: QuoteDecision, vendorName: string, error: unknown): string {
	const verb = verbs[decision.outcome];
	const reason = errorReason(error);
	return `Could not ${verb} the quote from ${vendorName}, so it is pending again: ${reason}.`;
}
