import { createLogger, createServer } from 'vite';
import { expect, test } from 'vitest';
import manifest from '../package.json' with { type: 'json' };
import router from '../../router/package.json' with { type: 'json' };
import { supportedVite, unsupportedVite } from '../src/vite/supported-vite.ts';

const told = (version: string) =>
	`Markless ${manifest.version} needs Vite 8.4.0 or newer, below 9. This app has ${version}. Run \`npm install -D vite@^8.4.0\`.`;

test.each(['7.3.1', '8.1.7', '8.3.9', '9.0.0', '9.0.0-beta.1'])('Vite %s is outside the range', async (version) => {
	expect(await unsupportedVite(version)).toBe(told(version));
});

test.each(['8.4.0', '8.4.6', '8.4.5000', '8.5.0-beta.0', '8.12.1'])('Vite %s is inside the range', async (version) => {
	expect(await unsupportedVite(version)).toBeUndefined();
});

// A real build's warning is proved by packages/cli/test/starter-vite-range.test.ts, on an older Vite.
test.each([
	['8.1.7', [told('8.1.7')]],
	['8.4.0', []],
])('a dev server on Vite %s starts, and warns once or not at all', async (version, expected) => {
	const warned: string[] = [];
	const server = await createServer({
		configFile: false,
		customLogger: { ...createLogger('silent'), warn: (message: string) => void warned.push(message) },
		plugins: [supportedVite(version)],
		server: { middlewareMode: true, ws: false, watch: null },
		optimizeDeps: { noDiscovery: true },
	});
	await server.close();
	expect(warned).toEqual(expected);
});

test('the bundler and the router ask for the same Vite', () => {
	expect(manifest.peerDependencies.vite).toBe('^8.4.0');
	expect(router.peerDependencies.vite).toBe(manifest.peerDependencies.vite);
});
