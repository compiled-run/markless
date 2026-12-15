import type { EndpointHttpContext } from '@markless/router';
import * as v from 'valibot';
import { IdParams } from '../../../lib/fields.ts';
import { CreateQuoteRequest, Quote } from '../../../lib/quotes.ts';
import { badRequest, readBody, reply } from '../../../lib/validate.ts';
import { systemClock } from '../../../server/clock.ts';
import { errorResponse } from '../../../server/errors.ts';
import { addQuote } from '../../../server/quotes.ts';

export default async function create({ params, request }: EndpointHttpContext<{ id: string }>) {
	const target = v.safeParse(IdParams, params);
	if (!target.success) return badRequest(target.issues);
	const input = await readBody(request, CreateQuoteRequest);
	if (!input.success) return badRequest(input.issues);
	try {
		return reply(Quote, await addQuote(target.output.id, input.output, systemClock), 201);
	} catch (error) {
		return errorResponse(error);
	}
}
