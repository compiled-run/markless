import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vite-plus/test';
import { HOSTS, PRESET, SOCKET_X, nextHost, said, socketAt, within } from './model.ts';

const page = readFileSync(new URL('../../../pages/router/deploying.mdx', import.meta.url), 'utf8');

describe('the charging counter', () => {
	it('names the presets the page documents', () => {
		expect(PRESET).toEqual({ node: 'node-server', vercel: 'vercel', cloudflare: 'cloudflare-module' });
		for (const host of HOSTS) if (host !== 'node') expect(page).toContain(`NITRO_PRESET=${PRESET[host]}`);
	});

	it('finds the socket under the dock, and none beyond them', () => {
		for (const host of HOSTS) expect(socketAt(SOCKET_X[host] + 20)).toBe(host);
		expect(socketAt(690)).toBeNull();
		expect(nextHost('cloudflare', 1)).toBe('node');
		expect(nextHost('node', -1)).toBe('cloudflare');
		expect(within(900, 0, 650)).toBe(650);
	});

	it('says only the prongs changed', () => {
		expect(said('node')).toContain('no preset');
		expect(said('vercel')).toContain('NITRO_PRESET=vercel');
	});

	it('is on the Deploying page under its own heading', () => {
		expect(page).toContain("import ChargingCounter from '../../components/figures/deploying-charger/charger.tsrx';");
		expect(page.indexOf('## The same code builds for any host')).toBeLessThan(page.indexOf('<ChargingCounter />'));
	});
});
