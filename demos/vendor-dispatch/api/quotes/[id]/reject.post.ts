import type { EndpointHttpContext } from '@markless/router';
import * as v from 'valibot';
import { IdParams } from '../../../lib/fields.ts';
import { Quote, QuoteActionRequest } from '../../../lib/quotes.ts';
import { badRequest, readBody, replyOrGoBack } from '../../../lib/validate.ts';
import { systemClock } from '../../../server/clock.ts';
import { errorResponse } from '../../../server/errors.ts';
import { rejectQuote } from '../../../server/approvals.ts';

export default async function reject({ params, request }: EndpointHttpContext<{ id: string }>) {
	const target = v.safeParse(IdParams, params);
	if (!target.success) return badRequest(target.issues);
	const input = await readBody(request, QuoteActionRequest);
	if (!input.success) return badRequest(input.issues);
	try {
		const rejected = await rejectQuote(target.output.id, input.output.actor, systemClock);
		return replyOrGoBack(request, Quote, rejected);
	} catch (error) {
		return errorResponse(error);
	}
}
