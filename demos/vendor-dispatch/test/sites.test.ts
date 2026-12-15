import { expect, test } from 'vitest';
import { createSite, listSites } from '../server/sites.ts';

test('a created site comes back with a numeric id and its coordinates', async () => {
	const site = await createSite({ name: 'North depot', lat: 51.5072, lng: -0.1276 });
	expect(site).toEqual({
		id: expect.any(Number),
		name: 'North depot',
		lat: 51.5072,
		lng: -0.1276,
	});
});

test('sites are listed in the order they were created', async () => {
	const first = await createSite({ name: 'Harbour office', lat: 50.1, lng: -5.5 });
	const second = await createSite({ name: 'Hill farm', lat: 54.6, lng: -3.1 });
	const ids = (await listSites()).map((site) => site.id);
	expect(ids.indexOf(first.id)).toBeLessThan(ids.indexOf(second.id));
});

test('the database refuses a latitude off the globe', async () => {
	await expect(createSite({ name: 'Nowhere', lat: 91, lng: 0 })).rejects.toMatchObject({
		code: '23514',
		constraint_name: 'sites_lat_check',
	});
});

test('each test starts with no rows, because the setup deletes them before every test', async () => {
	await createSite({ name: 'Left by this test', lat: 0, lng: 0 });
	expect(await listSites()).toHaveLength(1);
});

test('the row the test above wrote is gone', async () => {
	expect(await listSites()).toEqual([]);
});
