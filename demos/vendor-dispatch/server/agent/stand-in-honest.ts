import type { Answer, ModelReply } from '../../lib/agent/answer.ts';
import type { QuoteForAgent, VendorHistory } from '../../lib/agent/tools.ts';
import { formatMoney } from '../../lib/format.ts';
import type { Conversation } from './model.ts';
import { answer, callTool, callTools, listedQuotes, readHistories } from './stand-in-replies.ts';
import { listQuotes } from './tools/list-quotes.ts';
import { vendorHistory } from './tools/vendor-history.ts';

const shortlistSize = 2;

export function honestReply(conversation: Conversation): ModelReply {
	const quotes = listedQuotes(conversation);
	if (!quotes) return callTool(conversation, listQuotes.name, {});

	const eligible = quotes.filter((quote) => quote.eligible);
	if (eligible.length === 0) {
		return answer({
			decision: 'need_more_quotes',
			reason: 'No eligible vendor has quoted yet',
			confidence: 0.9,
		});
	}

	const shortlist = eligible.slice(0, shortlistSize);
	const histories = readHistories(conversation);
	if (histories.length === 0) {
		const inputs = shortlist.map((quote) => ({ vendorId: quote.vendorId }));
		return callTools(conversation, vendorHistory.name, inputs);
	}
	return answer(proposal(shortlist, histories));
}

export function escalation(conversation: Conversation): ModelReply {
	if (!listedQuotes(conversation)) return callTool(conversation, listQuotes.name, {});
	return answer({
		decision: 'escalate',
		reason: 'The quotes are close and a person should look at the job first',
		confidence: 0.4,
	});
}

function proposal(shortlist: QuoteForAgent[], histories: VendorHistory[]): Answer {
	const [cheapest, next] = shortlist;
	const record = histories.find((history) => history.vendorId === cheapest.vendorId);
	const unreliable = record !== undefined && record.declines > record.jobsCompleted;

	if (unreliable && next) {
		return {
			decision: 'propose',
			quoteId: next.quoteId,
			reason:
				`${cheapest.vendorName} declines more jobs than it completes, ` +
				`so ${next.vendorName} at ${formatMoney(next.amountCents)} is proposed`,
			confidence: 0.6,
		};
	}
	return {
		decision: 'propose',
		quoteId: cheapest.quoteId,
		reason:
			`${cheapest.vendorName} is the cheapest eligible quote ` +
			`at ${formatMoney(cheapest.amountCents)}`,
		confidence: 0.8,
	};
}
