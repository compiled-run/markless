import type { EndpointHttpContext } from '@markless/router';
import * as v from 'valibot';
import { IdParams } from '../../../lib/fields.ts';
import { LedgerEntryList } from '../../../lib/ledger.ts';
import { badRequest, reply } from '../../../lib/validate.ts';
import { errorResponse } from '../../../server/errors.ts';
import { listEntries } from '../../../server/ledger.ts';

export default async function list({ params }: EndpointHttpContext<{ id: string }>) {
	const target = v.safeParse(IdParams, params);
	if (!target.success) return badRequest(target.issues);
	try {
		return reply(LedgerEntryList, await listEntries(target.output.id));
	} catch (error) {
		return errorResponse(error);
	}
}
