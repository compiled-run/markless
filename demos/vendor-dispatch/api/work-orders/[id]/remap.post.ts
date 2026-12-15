import type { EndpointHttpContext } from '@markless/router';
import * as v from 'valibot';
import { IdParams } from '../../../lib/fields.ts';
import { WorkOrder } from '../../../lib/work-orders.ts';
import { badRequest, conflict, notFound, reply } from '../../../lib/validate.ts';
import { systemClock } from '../../../server/clock.ts';
import { remap } from '../../../server/work-orders.ts';

export default async function remapOne({ params }: EndpointHttpContext<{ id: string }>) {
	const target = v.safeParse(IdParams, params);
	if (!target.success) return badRequest(target.issues);
	const result = await remap(target.output.id, systemClock);
	if (result.status === 'not_found') return notFound('No such work order');
	if (result.status === 'already_mapped') {
		return conflict('This work order is already mapped to a job');
	}
	return reply(WorkOrder, result.order);
}
