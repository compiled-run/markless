import type { EndpointHttpContext } from '@markless/router';
import * as v from 'valibot';
import { IdParams } from '../../../lib/fields.ts';
import { CreateLedgerEntryRequest, LedgerEntry } from '../../../lib/ledger.ts';
import { badRequest, readBody, reply } from '../../../lib/validate.ts';
import { systemClock } from '../../../server/clock.ts';
import { respond } from '../../../server/errors.ts';
import { recordPayment } from '../../../server/ledger.ts';

export default async function create({ params, request }: EndpointHttpContext<{ id: string }>) {
	return await respond(async () => {
		const target = v.safeParse(IdParams, params);
		if (!target.success) return badRequest(target.issues);
		const input = await readBody(request, CreateLedgerEntryRequest);
		if (!input.success) return badRequest(input.issues);
		const entry = await recordPayment(target.output.id, input.output, systemClock);
		return reply(LedgerEntry, entry, 201);
	});
}
