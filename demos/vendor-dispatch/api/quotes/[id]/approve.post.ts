import type { EndpointHttpContext } from '@markless/router';
import * as v from 'valibot';
import { IdParams } from '../../../lib/fields.ts';
import { Assignment, QuoteActionRequest } from '../../../lib/quotes/quotes.ts';
import { badRequest, readBody, replyOrGoBack } from '../../../lib/validate.ts';
import { approveQuote } from '../../../server/quotes/approvals.ts';
import { systemClock } from '../../../server/clock.ts';
import { respond } from '../../../server/errors.ts';

export default async function approve({ params, request }: EndpointHttpContext<{ id: string }>) {
	return await respond(async () => {
		const target = v.safeParse(IdParams, params);
		if (!target.success) return badRequest(target.issues);
		const input = await readBody(request, QuoteActionRequest);
		if (!input.success) return badRequest(input.issues);
		const assignment = await approveQuote(target.output.id, input.output.actor, systemClock);
		return replyOrGoBack(request, Assignment, assignment);
	});
}
