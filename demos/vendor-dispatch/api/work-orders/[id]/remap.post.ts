import type { EndpointHttpContext } from '@markless/router';
import * as v from 'valibot';
import { IdParams } from '../../../lib/fields.ts';
import { badRequest, replyOrGoBack } from '../../../lib/validate.ts';
import { WorkOrder } from '../../../lib/work-orders/work-orders.ts';
import { systemClock } from '../../../server/clock.ts';
import { respond } from '../../../server/errors.ts';
import { remap } from '../../../server/work-orders/work-orders.ts';

export default async function remapOrder({ params, request }: EndpointHttpContext<{ id: string }>) {
	return await respond(async () => {
		const target = v.safeParse(IdParams, params);
		if (!target.success) return badRequest(target.issues);
		return replyOrGoBack(request, WorkOrder, await remap(target.output.id, systemClock));
	});
}
