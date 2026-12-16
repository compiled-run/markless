import type { EndpointHttpContext } from '@markless/router';
import { badRequest, readBody, reply } from '../lib/validate.ts';
import { IngestWorkOrderRequest, WorkOrder } from '../lib/work-orders/work-orders.ts';
import { systemClock } from '../server/clock.ts';
import { respond } from '../server/errors.ts';
import { ingest } from '../server/work-orders/work-orders.ts';

export default async function receive({ request }: EndpointHttpContext) {
	return await respond(async () => {
		const input = await readBody(request, IngestWorkOrderRequest);
		if (!input.success) return badRequest(input.issues);
		const result = await ingest(input.output.source, input.output.payload, systemClock);
		return reply(WorkOrder, result.order, result.status === 'stored' ? 201 : 200);
	});
}
