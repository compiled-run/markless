import { mkdirSync, mkdtempSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'pathe';
import { createLogger, resolveConfig } from 'vite';
import { afterAll, describe, expect, test } from 'vitest';
import { mixedVersionsPlugin, mixedVersions } from '../src/mixed-versions.ts';

const directory = mkdtempSync(join(tmpdir(), 'markless-mixed-versions-'));
afterAll(() => rmSync(directory, { recursive: true, force: true }));

type Manifest = { readonly version: string; readonly dependencies?: Record<string, string> };

// Each package pins the others the way the published ones do.
const release = (version: string) => ({
	'@markless/core': { version, dependencies: { '@markless/router': version } },
	'@markless/router': { version, dependencies: { '@markless/compiler': version } },
	'@markless/compiler': { version, dependencies: { '@markless/yuku': '0.11.0' } },
	'@markless/ui': { version, dependencies: { '@markless/core': version } },
});

function app(
	name: string,
	packages: Record<string, Manifest>,
	options: { readonly lockfile?: string; readonly layout?: 'flat' | 'pnpm' } = {},
) {
	const root = join(directory, name);
	mkdirSync(root, { recursive: true });
	const { '@markless/compiler': compiler, ...others } = packages;
	const wanted = (entries: Record<string, Manifest>) =>
		Object.fromEntries(Object.keys(entries).map((key) => [key, '*']));
	writeFileSync(
		join(root, 'package.json'),
		JSON.stringify({
			dependencies: wanted(others),
			devDependencies: compiler ? { '@markless/compiler': '*' } : {},
		}),
	);
	if (options.lockfile) writeFileSync(join(root, options.lockfile), '');
	for (const [key, manifest] of Object.entries(packages)) {
		const visible = join(root, 'node_modules', key);
		const stored =
			options.layout === 'pnpm'
				? join(
						root,
						'node_modules/.pnpm',
						`${key.replace('/', '+')}@${manifest.version}`,
						'node_modules',
						key,
					)
				: visible;
		mkdirSync(stored, { recursive: true });
		writeFileSync(join(stored, 'package.json'), JSON.stringify({ name: key, ...manifest }));
		if (stored === visible) continue;
		mkdirSync(dirname(visible), { recursive: true });
		symlinkSync(stored, visible, 'dir');
	}
	return root;
}

const old = release('0.29.0');
const next = release('0.30.0');

describe('mixedVersions', () => {
	test('names the package left behind, both versions and the command', async () => {
		const root = app('compiler-left', {
			...next,
			'@markless/compiler': old['@markless/compiler'],
		});
		expect(await mixedVersions(root)).toBe(
			'@markless/compiler is 0.29.0, but @markless/core is 0.30.0. Run: npm install @markless/compiler@0.30.0',
		);
	});

	test.each([
		[
			'only core moved',
			{ ...old, '@markless/core': next['@markless/core'] },
			['@markless/router', '@markless/compiler', '@markless/ui'],
		],
		[
			'only the router moved',
			{ ...old, '@markless/router': next['@markless/router'] },
			['@markless/core', '@markless/compiler', '@markless/ui'],
		],
		['ui left behind', { ...next, '@markless/ui': old['@markless/ui'] }, ['@markless/ui']],
		[
			'only ui moved',
			{ ...old, '@markless/ui': next['@markless/ui'] },
			['@markless/core', '@markless/router', '@markless/compiler'],
		],
	])('finds the older ones when %s', async (name, packages, behind) => {
		const warning = await mixedVersions(app(name.replaceAll(' ', '-'), packages));
		for (const each of behind) expect(warning).toContain(`${each} is 0.29.0`);
		expect(warning).toContain('is 0.30.0');
		for (const each of behind) expect(warning).toContain(`${each}@0.30.0`);
	});

	test.each([
		['pnpm-lock.yaml', 'pnpm add'],
		['bun.lock', 'bun add'],
		['yarn.lock', 'yarn add'],
		['package-lock.json', 'npm install'],
	])('gives the command that goes with %s', async (lockfile, command) => {
		const root = app(
			`lock-${lockfile}`,
			{ ...next, '@markless/ui': old['@markless/ui'] },
			{ lockfile, layout: lockfile === 'pnpm-lock.yaml' ? 'pnpm' : 'flat' },
		);
		expect(await mixedVersions(root)).toContain(`Run: ${command} @markless/ui@0.30.0`);
	});

	test('takes a release over its prerelease', async () => {
		const beta = release('0.30.0-beta.2');
		const root = app('prerelease', { ...beta, '@markless/ui': next['@markless/ui'] });
		expect(await mixedVersions(root)).toContain('Run: npm install @markless/core@0.30.0');
	});

	test('says nothing when all are of one release, or are linked source', async () => {
		expect(await mixedVersions(app('one-release', next))).toBeUndefined();
		const linked = { version: '0.30.0', dependencies: { '@markless/router': 'workspace:*' } };
		expect(
			await mixedVersions(
				app('linked', {
					'@markless/core': linked,
					'@markless/router': old['@markless/router'],
				}),
			),
		).toBeUndefined();
	});
});

test.each(['serve', 'build'] as const)('warns once on %s and does not stop', async (command) => {
	const root = app(`once-${command}`, { ...next, '@markless/ui': old['@markless/ui'] });
	const warnings: string[] = [];
	const customLogger = {
		...createLogger('silent'),
		warn: (message: string) => void warnings.push(message),
	};
	for (let time = 0; time < 2; time++)
		await resolveConfig(
			{ root, configFile: false, customLogger, plugins: [mixedVersionsPlugin()] },
			command,
		);
	expect(warnings).toEqual([
		'MARKLESS_MIXED_VERSIONS: Markless packages only work together on one version. @markless/ui is 0.29.0, but @markless/core is 0.30.0. Run: npm install @markless/ui@0.30.0',
	]);
});
