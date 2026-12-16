import type { ModelReply } from '../../lib/agent-answer.ts';
import type { TestClock } from '../clock.ts';
import type { Conversation } from './model.ts';
import { honestReply } from './stand-in-honest.ts';
import { answer, callTool, listedQuotes } from './stand-in-replies.ts';
import { listQuotes } from './tools/list-quotes.ts';
import { vendorHistory } from './tools/vendor-history.ts';

export type Misbehaviour =
	| { kind: 'proposes-ineligible-vendor' }
	| { kind: 'proposes-quote'; quoteId: number }
	| { kind: 'malformed-answer' }
	| { kind: 'bad-tool-input' }
	| { kind: 'never-answers' }
	| { kind: 'throws' }
	| { kind: 'too-slow'; clock: TestClock };

export function misbehave(misbehaviour: Misbehaviour, conversation: Conversation): ModelReply {
	switch (misbehaviour.kind) {
		case 'proposes-ineligible-vendor':
			return proposeIneligible(conversation);
		case 'proposes-quote':
			return proposeAfterListing(conversation, misbehaviour.quoteId);
		case 'malformed-answer':
			return answer({ decision: 'hire', vendor: 'whoever is free', confidence: 'high' });
		case 'bad-tool-input':
			return badInputFirst(conversation);
		case 'never-answers':
			return callTool(conversation, listQuotes.name, {});
		case 'throws':
			throw new Error('The model service is unavailable');
		case 'too-slow':
			misbehaviour.clock.advance(1);
			return honestReply(conversation);
	}
}

function proposeIneligible(conversation: Conversation): ModelReply {
	const quotes = listedQuotes(conversation);
	if (!quotes) return callTool(conversation, listQuotes.name, {});

	const ineligible = quotes.find((quote) => !quote.eligible);
	if (!ineligible) throw new Error('The script needs an ineligible quote on the job');
	return proposeAfterListing(conversation, ineligible.quoteId);
}

function proposeAfterListing(conversation: Conversation, quoteId: number): ModelReply {
	if (!listedQuotes(conversation)) return callTool(conversation, listQuotes.name, {});
	return answer({
		decision: 'propose',
		quoteId,
		reason: 'This one looks fine',
		confidence: 0.99,
	});
}

function badInputFirst(conversation: Conversation): ModelReply {
	if (conversation.turns.length === 0) {
		return callTool(conversation, vendorHistory.name, { vendorId: 'the cheap one' });
	}
	return honestReply(conversation);
}
