import type { EndpointHttpContext } from '@markless/router';
import * as v from 'valibot';
import { IdParams } from '../../../lib/fields.ts';
import { Quote, QuoteActionRequest } from '../../../lib/quotes/quotes.ts';
import { badRequest, readBody, replyOrGoBack } from '../../../lib/validate.ts';
import { rejectQuote } from '../../../server/quotes/approvals.ts';
import { systemClock } from '../../../server/clock.ts';
import { respond } from '../../../server/errors.ts';

export default async function reject({ params, request }: EndpointHttpContext<{ id: string }>) {
	return await respond(async () => {
		const target = v.safeParse(IdParams, params);
		if (!target.success) return badRequest(target.issues);
		const input = await readBody(request, QuoteActionRequest);
		if (!input.success) return badRequest(input.issues);
		return replyOrGoBack(
			request,
			Quote,
			await rejectQuote(target.output.id, input.output.actor, systemClock),
		);
	});
}
