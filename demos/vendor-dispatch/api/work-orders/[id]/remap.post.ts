import type { EndpointHttpContext } from '@markless/router';
import * as v from 'valibot';
import { WorkOrder, WorkOrderParams } from '../../../lib/work-orders.ts';
import { badRequest, conflict, notFound, reply } from '../../../lib/validate.ts';
import { createJobFromWorkOrder } from '../../../server/inbound-seams.ts';
import { remap } from '../../../server/work-orders.ts';

export default async function remapOne({ params }: EndpointHttpContext) {
	const input = v.safeParse(WorkOrderParams, params);
	if (!input.success) return badRequest(input.issues);
	const result = await remap(input.output.id, createJobFromWorkOrder);
	if (result.status === 'not_found') return notFound('No such work order');
	if (result.status === 'already_mapped') return conflict('This work order is already mapped to a job');
	return reply(WorkOrder, result.order);
}
