import type { EndpointHttpContext } from '@markless/router';
import * as v from 'valibot';
import { IdParams } from '../../../lib/fields.ts';
import { CreateLedgerEntryRequest, LedgerEntry } from '../../../lib/ledger.ts';
import { badRequest, conflict, notFound, readBody, reply } from '../../../lib/validate.ts';
import { systemClock } from '../../../server/clock.ts';
import { recordRefund } from '../../../server/ledger.ts';

export default async function create({ params, request }: EndpointHttpContext<{ id: string }>) {
	const target = v.safeParse(IdParams, params);
	if (!target.success) return badRequest(target.issues);
	const input = await readBody(request, CreateLedgerEntryRequest);
	if (!input.success) return badRequest(input.issues);
	const entry = await recordRefund(systemClock, target.output.id, input.output);
	if (entry === 'no such job') return notFound('No such job');
	if (entry === 'refund exceeds payments') {
		return conflict('The refund is larger than what has been paid');
	}
	return reply(LedgerEntry, entry, 201);
}
