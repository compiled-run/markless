import type { EndpointHttpContext } from '@markless/router';
import { CreateSiteRequest, Site } from '../lib/sites.ts';
import { badRequest, readBody, reply } from '../lib/validate.ts';
import { createSite } from '../server/sites.ts';

export default async function create({ request }: EndpointHttpContext) {
	const input = await readBody(request, CreateSiteRequest);
	if (!input.success) return badRequest(input.issues);
	return reply(Site, await createSite(input.output), 201);
}
