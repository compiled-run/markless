import * as v from 'valibot';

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

export const SiteList = v.array(Site);

export type NewSite = v.InferOutput<typeof CreateSiteRequest>;
export type Site = v.InferOutput<typeof Site>;
