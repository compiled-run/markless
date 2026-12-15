import { SiteList } from '../lib/sites.ts';
import { reply } from '../lib/validate.ts';
import { listSites } from '../server/sites.ts';

export default async function list() {
	return reply(SiteList, await listSites());
}
