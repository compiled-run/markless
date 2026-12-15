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
	const { sites } = await listSites({ limit: 100 });
	expect(sites.map((site) => site.id)).toEqual([first.id, second.id]);
});

test('sites are listed a page at a time, the next page starting after the last id shown', async () => {
	const created = [];
	for (const name of ['Dock', 'Mill', 'Yard']) {
		created.push(await createSite({ name, lat: 52, lng: 1 }));
	}
	const ids = created.map((site) => site.id);

	const firstPage = await listSites({ limit: 2 });
	expect(firstPage).toEqual({ sites: created.slice(0, 2), nextAfter: ids[1] });
	const lastPage = await listSites({ after: ids[1], limit: 2 });
	expect(lastPage).toEqual({ sites: created.slice(2), nextAfter: null });
});

test('the database refuses a latitude off the globe', async () => {
	await expect(createSite({ name: 'Nowhere', lat: 91, lng: 0 })).rejects.toMatchObject({
		code: '23514',
		constraint_name: 'sites_lat_check',
	});
});

test('each test starts with no rows, because the setup deletes them before every test', async () => {
	await createSite({ name: 'Left by this test', lat: 0, lng: 0 });
	expect((await listSites({ limit: 100 })).sites).toHaveLength(1);
});

test('the row the test above wrote is gone', async () => {
	expect((await listSites({ limit: 100 })).sites).toEqual([]);
});
