import type { EndpointHttpContext } from '@markless/router';
import * as v from 'valibot';
import { IdParams } from '../../lib/fields.ts';
import { JobDetail } from '../../lib/jobs/jobs.ts';
import { badRequest, reply } from '../../lib/validate.ts';
import { respond } from '../../server/errors.ts';
import { getJobDetail } from '../../server/jobs/detail.ts';

export default async function detail({ params }: EndpointHttpContext<{ id: string }>) {
	return await respond(async () => {
		const target = v.safeParse(IdParams, params);
		if (!target.success) return badRequest(target.issues);
		return reply(JobDetail, await getJobDetail(target.output.id));
	});
}
