import type { EndpointHttpContext } from '@markless/router';
import * as v from 'valibot';
import { IdParams } from '../../../lib/fields.ts';
import { Balance } from '../../../lib/ledger.ts';
import { badRequest, notFound, reply } from '../../../lib/validate.ts';
import { balance } from '../../../server/balance.ts';

export default async function get({ params }: EndpointHttpContext<{ id: string }>) {
	const target = v.safeParse(IdParams, params);
	if (!target.success) return badRequest(target.issues);
	const balanceCents = await balance(target.output.id);
	if (balanceCents === 'no such job') return notFound('No such job');
	return reply(Balance, { jobId: target.output.id, balanceCents });
}
