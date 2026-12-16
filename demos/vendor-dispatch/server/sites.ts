import type { ISql } from 'postgres';
import type { NewSite, Site, SiteCursor, SiteList } from '../lib/sites.ts';
import { sql } from './db.ts';
import { NotFoundError } from './errors.ts';
import { pageOf } from './paging.ts';

export async function createSite(site: NewSite, database: ISql = sql): Promise<Site> {
	const [created] = await database<Site[]>`
		insert into sites (name, lat, lng)
		values (${site.name}, ${site.lat}, ${site.lng})
		returning id, name, lat, lng
	`;
	return created;
}

export async function getSite(id: number, database: ISql = sql): Promise<Site> {
	const [site] = await database<Site[]>`
		select id, name, lat, lng
		from sites
		where id = ${id}
	`;
	if (!site) throw new NotFoundError(`No site ${id}`);
	return site;
}

export async function listSites(cursor: SiteCursor): Promise<SiteList> {
	const sites = await sql<Site[]>`
		select id, name, lat, lng
		from sites
		where id > ${cursor.after ?? 0}
		order by id
		limit ${cursor.limit + 1}
	`;
	const page = pageOf(sites, cursor.limit);
	return { sites: page.rows, nextAfter: page.next };
}
