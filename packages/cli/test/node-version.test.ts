import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { expect, test } from 'vitest';
import { parse } from 'yaml';
import { SUPPORTED_NODE, SUPPORTED_NODE_RANGE, unsupportedNode } from '../src/node-version.ts';

const require = createRequire(import.meta.url);

test('accepts exactly the Node.js versions the starter build tools accept', () => {
	for (const version of ['22.22.0', '22.23.1', '24.11.0', '24.15.2', '26.0.0', 'v27.1.0']) {
		expect(unsupportedNode({ node: version }), version).toBeNull();
	}
	for (const version of ['18.20.4', '20.19.0', '21.7.3', '22.21.9', '23.11.0', '24.10.9', '25.9.0']) {
		expect(unsupportedNode({ node: version }), version).toContain(`this is v${version}`);
	}
});

test('names the versions to install and where', () => {
	expect(unsupportedNode({ node: '18.17.0' })).toBe(
		'Markless needs Node.js 22.22+, 24.11+ or 26+, and this is v18.17.0. Install the latest LTS from https://nodejs.org, then run this again.',
	);
});

test('lets Bun through whatever Node.js version it reports', () => {
	expect(unsupportedNode({ node: '24.3.0', bun: '1.3.14' })).toBeNull();
});

test('is the versions both vite-plus and Nitro accept, and the package engines', () => {
	const vitePlus = JSON.parse(readFileSync(require.resolve('vite-plus/package.json'), 'utf8'));
	const nitro = JSON.parse(
		readFileSync(new URL('../../router/node_modules/nitro/package.json', import.meta.url), 'utf8'),
	);
	expect(vitePlus.engines.node).toBe('^22.18.0 || ^24.11.0 || >=26.0.0');
	expect(nitro.engines.node).toBe('>=22.22.0');
	expect(SUPPORTED_NODE_RANGE).toBe('^22.22.0 || ^24.11.0 || >=26.0.0');
	const cli = JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8'));
	expect(cli.engines.node).toBe(SUPPORTED_NODE_RANGE);
});

test('new apps, their README, the website and the CI job on the oldest Node.js all name the same versions', () => {
	const read = (path: string) => readFileSync(new URL(path, import.meta.url), 'utf8');
	const [, named] = /needs Node\.js (.+), and this is/.exec(unsupportedNode({ node: '18.17.0' })!)!;
	for (const format of ['node', 'bun'])
		expect(JSON.parse(read(`../templates/formats/${format}/package.json`)).engines.node, format).toBe(
			SUPPORTED_NODE_RANGE,
		);
	expect(read('../templates/common/README.md')).toContain(`It needs Node.js ${named}.`);
	expect(read('../../../website/pages/reference/cli.mdx')).toContain(`it needs ${named}`);
	const job = parse(read('../../../.github/workflows/ci.yml')).jobs['package-manager-matrix'];
	const setup = job.steps.find((step: { uses?: string }) => step.uses?.startsWith('actions/setup-node'));
	const oldest = SUPPORTED_NODE[0];
	expect(setup.with['node-version']).toBe(`${oldest.major}.${oldest.minor}.0`);
});
