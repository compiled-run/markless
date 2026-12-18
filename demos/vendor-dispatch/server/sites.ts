import type { ISql } from 'postgres';
import type { NewSite, Site } from '../lib/sites.ts';
import { sql } from './db.ts';

export async function createSite(site: NewSite, database: ISql = sql): Promise<Site> {
	const [created] = await database<Site[]>`
		insert into sites (name, lat, lng)
		values (${site.name}, ${site.lat}, ${site.lng})
		returning id, name, lat, lng
	`;
	return created;
}

export async function listSites(): Promise<Site[]> {
	return await sql<Site[]>`
		select id, name, lat, lng
		from sites
		order by id
	`;
}
