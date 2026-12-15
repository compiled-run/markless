import type { EndpointHttpContext } from '@markless/router';
import * as v from 'valibot';
import { IdParams } from '../../../lib/fields.ts';
import { LedgerEntryList } from '../../../lib/ledger.ts';
import { badRequest, notFound, reply } from '../../../lib/validate.ts';
import { listEntries } from '../../../server/ledger.ts';

export default async function list({ params }: EndpointHttpContext<{ id: string }>) {
	const target = v.safeParse(IdParams, params);
	if (!target.success) return badRequest(target.issues);
	const entries = await listEntries(target.output.id);
	if (entries === 'no such job') return notFound('No such job');
	return reply(LedgerEntryList, entries);
}
