import type { EndpointHttpContext } from '@markless/router';
import * as v from 'valibot';
import { Balance, JobIdParam } from '../../../lib/ledger.ts';
import { notFound, reply } from '../../../lib/validate.ts';
import { balance } from '../../../server/balance.ts';

export default async function get({ params }: EndpointHttpContext<{ id: string }>) {
	const jobId = v.safeParse(JobIdParam, params.id);
	if (!jobId.success) return notFound('No such job');
	const balanceCents = await balance(jobId.output);
	if (balanceCents === 'no such job') return notFound('No such job');
	return reply(Balance, { jobId: jobId.output, balanceCents });
}
