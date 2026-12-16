import type { EndpointHttpContext } from '@markless/router';
import * as v from 'valibot';
import { IdParams } from '../../../lib/fields.ts';
import { Balance } from '../../../lib/ledger/ledger.ts';
import { badRequest, reply } from '../../../lib/validate.ts';
import { balance } from '../../../server/ledger/balance.ts';
import { respond } from '../../../server/errors.ts';

export default async function detail({ params }: EndpointHttpContext<{ id: string }>) {
	return await respond(async () => {
		const target = v.safeParse(IdParams, params);
		if (!target.success) return badRequest(target.issues);
		const jobId = target.output.id;
		return reply(Balance, { jobId, balanceCents: await balance(jobId) });
	});
}
