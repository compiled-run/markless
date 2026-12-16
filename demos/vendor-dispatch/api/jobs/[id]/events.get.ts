import type { EndpointHttpContext } from '@markless/router';
import * as v from 'valibot';
import { IdParams } from '../../../lib/fields.ts';
import { EventPage, ListEventsQuery } from '../../../lib/jobs/jobs.ts';
import { badRequest, readQuery, reply } from '../../../lib/validate.ts';
import { respond } from '../../../server/errors.ts';
import { listEventPage } from '../../../server/jobs/events.ts';

export default async function list({ params, url }: EndpointHttpContext<{ id: string }>) {
	return await respond(async () => {
		const target = v.safeParse(IdParams, params);
		if (!target.success) return badRequest(target.issues);
		const cursor = readQuery(url, ListEventsQuery);
		if (!cursor.success) return badRequest(cursor.issues);
		return reply(EventPage, await listEventPage(target.output.id, cursor.output));
	});
}
