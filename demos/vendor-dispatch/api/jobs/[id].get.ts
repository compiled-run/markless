import type { EndpointHttpContext } from '@markless/router';
import * as v from 'valibot';
import { IdParams } from '../../lib/fields.ts';
import { JobDetail } from '../../lib/jobs.ts';
import { badRequest, reply } from '../../lib/validate.ts';
import { errorResponse } from '../../server/errors.ts';
import { getJobDetail } from '../../server/job-detail.ts';

export default async function detail({ params }: EndpointHttpContext<{ id: string }>) {
	const target = v.safeParse(IdParams, params);
	if (!target.success) return badRequest(target.issues);
	try {
		return reply(JobDetail, await getJobDetail(target.output.id));
	} catch (error) {
		return errorResponse(error);
	}
}
