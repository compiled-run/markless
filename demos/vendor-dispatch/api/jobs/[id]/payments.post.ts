import type { EndpointHttpContext } from '@markless/router';
import * as v from 'valibot';
import { CreateLedgerEntryRequest, JobIdParam, LedgerEntry } from '../../../lib/ledger.ts';
import { badRequest, notFound, readBody, reply } from '../../../lib/validate.ts';
import { systemClock } from '../../../server/clock.ts';
import { recordPayment } from '../../../server/ledger.ts';

export default async function create({ params, request }: EndpointHttpContext<{ id: string }>) {
	const jobId = v.safeParse(JobIdParam, params.id);
	if (!jobId.success) return notFound('No such job');
	const input = await readBody(request, CreateLedgerEntryRequest);
	if (!input.success) return badRequest(input.issues);
	const entry = await recordPayment(systemClock, jobId.output, input.output);
	if (entry === 'no such job') return notFound('No such job');
	return reply(LedgerEntry, entry, 201);
}
