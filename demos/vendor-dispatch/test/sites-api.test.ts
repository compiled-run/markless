import * as v from 'valibot';
import { expect, test } from 'vitest';
import listSites from '../api/sites.get.ts';
import createSite from '../api/sites.post.ts';
import { Site, SiteList } from '../lib/sites.ts';
import { apiContext } from './support/api.ts';

function post(body: unknown) {
	const request = new Request('http://localhost/api/sites', {
		method: 'POST',
		body: JSON.stringify(body),
	});
	return createSite(apiContext(request, {}));
}

test('POST /api/sites answers 201 with the new site, and GET /api/sites lists it', async () => {
	const created = await post({ name: '  Riverside works ', lat: 52.2, lng: 0.12 });
	expect(created.status).toBe(201);
	const site = v.parse(Site, await created.json());
	expect(site.name).toBe('Riverside works');

	const listed = await listSites();
	expect(listed.status).toBe(200);
	expect(v.parse(SiteList, await listed.json())).toContainEqual(site);
});

test('POST /api/sites answers 400 naming each bad field', async () => {
	const response = await post({ name: '', lat: 200 });
	expect(response.status).toBe(400);
	const body = await response.json();
	expect(Object.keys(body.fields).sort()).toEqual(['lat', 'lng', 'name']);
});
