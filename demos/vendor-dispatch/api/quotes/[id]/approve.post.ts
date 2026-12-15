import type { EndpointHttpContext } from '@markless/router';
import * as v from 'valibot';
import { IdParams } from '../../../lib/fields.ts';
import { Assignment, QuoteActionRequest } from '../../../lib/quotes.ts';
import { badRequest, readBody, reply } from '../../../lib/validate.ts';
import { systemClock } from '../../../server/clock.ts';
import { errorResponse } from '../../../server/errors.ts';
import { approveQuote } from '../../../server/approvals.ts';

export default async function approve({ params, request }: EndpointHttpContext<{ id: string }>) {
	const target = v.safeParse(IdParams, params);
	if (!target.success) return badRequest(target.issues);
	const input = await readBody(request, QuoteActionRequest);
	if (!input.success) return badRequest(input.issues);
	try {
		return reply(
			Assignment,
			await approveQuote(target.output.id, input.output.actor, systemClock),
		);
	} catch (error) {
		return errorResponse(error);
	}
}
