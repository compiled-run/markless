import * as v from 'valibot';
import { QuotesForAgent } from '../../lib/agent/tools.ts';
import type { QuoteCandidate } from '../vendors.ts';
import type { Conversation } from './model.ts';
import { listQuotes } from './tools/list-quotes.ts';

export function unseenQuotes(
	conversation: Conversation,
	candidates: QuoteCandidate[],
): QuoteCandidate[] {
	const seen = lastListedQuoteIds(conversation);
	if (seen === null) return [];
	return candidates.filter((candidate) => !seen.has(candidate.quoteId));
}

function lastListedQuoteIds(conversation: Conversation): Set<number> | null {
	const results = conversation.turns.flatMap((turn) => turn.results);
	const listing = results.findLast((result) => result.tool === listQuotes.name && result.ok);
	if (!listing?.ok) return null;

	const quotes = v.parse(QuotesForAgent, listing.output);
	return new Set(quotes.map((quote) => quote.quoteId));
}
