import * as v from 'valibot';
import { IdText, PageSize } from './fields.ts';

export const CreateSiteRequest = v.object({
	name: v.pipe(v.string(), v.trim(), v.nonEmpty('Enter a name')),
	lat: v.pipe(v.number('Enter a latitude'), v.minValue(-90), v.maxValue(90)),
	lng: v.pipe(v.number('Enter a longitude'), v.minValue(-180), v.maxValue(180)),
});

export const Site = v.object({
	id: v.number(),
	name: v.string(),
	lat: v.number(),
	lng: v.number(),
});

export const ListSitesQuery = v.object({
	after: v.optional(IdText),
	limit: PageSize(100, 100),
});

export const SiteList = v.object({
	sites: v.array(Site),
	nextAfter: v.nullable(v.number()),
});

export type NewSite = v.InferOutput<typeof CreateSiteRequest>;
export type SiteCursor = v.InferOutput<typeof ListSitesQuery>;
export type SiteList = v.InferOutput<typeof SiteList>;
export type Site = v.InferOutput<typeof Site>;
