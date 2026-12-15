import type { EndpointHttpContext } from '@markless/router';
import * as v from 'valibot';
import { JobIdParam, LedgerEntryList } from '../../../lib/ledger.ts';
import { notFound, reply } from '../../../lib/validate.ts';
import { listEntries } from '../../../server/ledger.ts';

export default async function list({ params }: EndpointHttpContext<{ id: string }>) {
	const jobId = v.safeParse(JobIdParam, params.id);
	if (!jobId.success) return notFound('No such job');
	const entries = await listEntries(jobId.output);
	if (entries === 'no such job') return notFound('No such job');
	return reply(LedgerEntryList, entries);
}
