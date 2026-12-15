import type { EndpointHttpContext } from '@markless/router';
import { badRequest, readBody, reply } from '../lib/validate.ts';
import { IngestWorkOrderRequest, WorkOrder } from '../lib/work-orders.ts';
import { systemClock } from '../server/clock.ts';
import { errorResponse } from '../server/errors.ts';
import { ingest } from '../server/work-orders.ts';

export default async function receive({ request }: EndpointHttpContext) {
	const input = await readBody(request, IngestWorkOrderRequest);
	if (!input.success) return badRequest(input.issues);
	try {
		const result = await ingest(input.output.source, input.output.payload, systemClock);
		return reply(WorkOrder, result.order, result.status === 'stored' ? 201 : 200);
	} catch (error) {
		return errorResponse(error);
	}
}
