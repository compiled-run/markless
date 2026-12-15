import type { EndpointHttpContext } from '@markless/router';
import { ListSitesQuery, SiteList } from '../lib/sites.ts';
import { badRequest, readQuery, reply } from '../lib/validate.ts';
import { respond } from '../server/errors.ts';
import { listSites } from '../server/sites.ts';

export default async function list({ url }: EndpointHttpContext) {
	return await respond(async () => {
		const cursor = readQuery(url, ListSitesQuery);
		if (!cursor.success) return badRequest(cursor.issues);
		return reply(SiteList, await listSites(cursor.output));
	});
}
