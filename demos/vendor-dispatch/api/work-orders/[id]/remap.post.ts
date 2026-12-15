import type { EndpointHttpContext } from '@markless/router';
import * as v from 'valibot';
import { IdParams } from '../../../lib/fields.ts';
import { badRequest, replyOrGoBack } from '../../../lib/validate.ts';
import { WorkOrder } from '../../../lib/work-orders.ts';
import { systemClock } from '../../../server/clock.ts';
import { errorResponse } from '../../../server/errors.ts';
import { remap } from '../../../server/work-orders.ts';

export default async function remapOrder({ params, request }: EndpointHttpContext<{ id: string }>) {
	const target = v.safeParse(IdParams, params);
	if (!target.success) return badRequest(target.issues);
	try {
		return replyOrGoBack(request, WorkOrder, await remap(target.output.id, systemClock));
	} catch (error) {
		return errorResponse(error);
	}
}
