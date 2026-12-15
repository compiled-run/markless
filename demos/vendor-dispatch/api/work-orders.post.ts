import type { EndpointHttpContext } from '@markless/router';
import { IngestWorkOrderRequest, WorkOrder } from '../lib/work-orders.ts';
import { badRequest, conflict, readBody, reply } from '../lib/validate.ts';
import { systemClock } from '../server/clock.ts';
import { createJobFromWorkOrder } from '../server/inbound-seams.ts';
import { ingest } from '../server/work-orders.ts';

export default async function receive({ request }: EndpointHttpContext) {
	const input = await readBody(request, IngestWorkOrderRequest);
	if (!input.success) return badRequest(input.issues);
	const result = await ingest(input.output.source, input.output.payload, systemClock, createJobFromWorkOrder);
	if (result.status === 'different_payload') return conflict('This work order was already received with a different payload');
	return reply(WorkOrder, result.order, result.status === 'stored' ? 201 : 200);
}
