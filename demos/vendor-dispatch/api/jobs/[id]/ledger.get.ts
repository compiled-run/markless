import type { EndpointHttpContext } from '@markless/router';
import * as v from 'valibot';
import { IdParams } from '../../../lib/fields.ts';
import { LedgerEntryList } from '../../../lib/ledger/ledger.ts';
import { badRequest, reply } from '../../../lib/validate.ts';
import { respond } from '../../../server/errors.ts';
import { listEntries } from '../../../server/ledger/ledger.ts';

export default async function list({ params }: EndpointHttpContext<{ id: string }>) {
	return await respond(async () => {
		const target = v.safeParse(IdParams, params);
		if (!target.success) return badRequest(target.issues);
		return reply(LedgerEntryList, await listEntries(target.output.id));
	});
}
