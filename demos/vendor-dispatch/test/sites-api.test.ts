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

	const listed = await listSites(apiContext(new Request('http://localhost/api/sites'), {}));
	expect(listed.status).toBe(200);
	expect(v.parse(SiteList, await listed.json())).toEqual({ sites: [site], nextAfter: null });
});

test('GET /api/sites answers 400 for a page larger than 100', async () => {
	const request = new Request('http://localhost/api/sites?limit=101');
	const response = await listSites(apiContext(request, {}));
	expect(response.status).toBe(400);
	expect((await response.json()).fields).toEqual({ limit: ['Ask for at most 100'] });
});

test('POST /api/sites answers 400 naming each bad field', async () => {
	const response = await post({ name: '', lat: 200 });
	expect(response.status).toBe(400);
	const body = await response.json();
	expect(Object.keys(body.fields).sort()).toEqual(['lat', 'lng', 'name']);
});
