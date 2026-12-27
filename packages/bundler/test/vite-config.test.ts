import { mkdirSync, mkdtempSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import type { EnvironmentOptions, UserConfig } from 'vite';
import { join } from 'pathe';
import { afterAll, describe, expect, test } from 'vitest';
import {
	RESUME_ENTRY_SPECIFIER,
	STORAGE_FREE_RESUME_ENTRY_SPECIFIER,
} from '../src/source-module.ts';
import { markless } from '../src/vite/index.ts';
import {
	callConfigEnvironment,
	callConfig,
	callOutputOptions,
	createViteHookContext,
	getPlugin,
} from './helpers.ts';

describe('Vite config integration', () => {
	test('defaults production builds to a stripped execution log', () => {
		const plugin = getMarklessPlugin();
		callConfig(plugin, {}, { command: 'build' });

		expect(callTransformIndexHtml(plugin)).toBeUndefined();
	});

	test('keeps automatic execution logging for the dev server', () => {
		const plugin = getMarklessPlugin();
		callConfig(plugin, {}, { command: 'serve' });

		expect(callTransformIndexHtml(plugin)).toEqual([
			expect.objectContaining({ tag: 'script' }),
		]);
	});

	test.each(['auto', 'always'] as const)(
		'preserves explicit production executionLog %s',
		(executionLog) => {
			const plugin = getPlugin(markless({ executionLog }), 'vite-plugin-markless');
			callConfig(plugin, {}, { command: 'build' });

			expect(callTransformIndexHtml(plugin)).toEqual([
				expect.objectContaining({ tag: 'script' }),
			]);
		},
	);

	test('pre-bundles the resume entries emitted code imports on the dev server', async () => {
		const plugin = getMarklessPlugin();
		const config: UserConfig = { root: installedCoreRoot('installed') };
		await callConfig(plugin, config, { command: 'serve' });

		expect(config.optimizeDeps?.include).toEqual([
			RESUME_ENTRY_SPECIFIER,
			STORAGE_FREE_RESUME_ENTRY_SPECIFIER,
		]);
	});

	test('keeps a consumer optimizeDeps include and does not duplicate an entry', async () => {
		const plugin = getMarklessPlugin();
		const config: UserConfig = {
			root: installedCoreRoot('installed-consumer'),
			optimizeDeps: { include: ['some-dep', RESUME_ENTRY_SPECIFIER] },
		};
		await callConfig(plugin, config, { command: 'serve' });

		expect(config.optimizeDeps?.include).toEqual([
			'some-dep',
			RESUME_ENTRY_SPECIFIER,
			STORAGE_FREE_RESUME_ENTRY_SPECIFIER,
		]);
	});

	test('serves a linked @markless/core from source instead of pre-bundling it', async () => {
		const plugin = getMarklessPlugin();
		const config: UserConfig = { root: linkedCoreRoot('linked') };
		await callConfig(plugin, config, { command: 'serve' });

		expect(config.optimizeDeps).toBeUndefined();
	});

	test('pre-bundles a linked @markless/core when the consumer preserves symlinks', async () => {
		const plugin = getMarklessPlugin();
		const config: UserConfig = {
			root: linkedCoreRoot('linked-preserve'),
			resolve: { preserveSymlinks: true },
		};
		await callConfig(plugin, config, { command: 'serve' });

		expect(config.optimizeDeps?.include).toEqual([
			RESUME_ENTRY_SPECIFIER,
			STORAGE_FREE_RESUME_ENTRY_SPECIFIER,
		]);
	});

	test('keeps a dependency that ships Markless source out of the dev pre-bundle', async () => {
		const plugin = getMarklessPlugin();
		const root = installedCoreRoot('installed-ships-source');
		writeFileSync(
			join(root, 'package.json'),
			JSON.stringify({ dependencies: { '@markless/core': '1.0.0', '@acme/kit': '1.0.0' } }),
		);
		mkdirSync(join(root, 'node_modules', '@acme', 'kit'), { recursive: true });
		writeFileSync(
			join(root, 'node_modules', '@acme', 'kit', 'package.json'),
			JSON.stringify({ name: '@acme/kit', publishConfig: { marklessShipsSource: true } }),
		);
		const config: UserConfig = { root };
		await callConfig(plugin, config, { command: 'serve' });

		expect(config.optimizeDeps?.exclude).toEqual(['@acme/kit']);
	});

	test('leaves the dependency optimizer alone for production builds', () => {
		const plugin = getMarklessPlugin();
		const config: UserConfig = { root: installedCoreRoot('installed-build') };
		callConfig(plugin, config, { command: 'build' });

		expect(config.optimizeDeps?.include).toBeUndefined();
	});

	test('shares plugin state across app build environments', () => {
		expect(getMarklessPlugin().sharedDuringBuild).toBe(true);
	});

	test('sets output defaults on Vite client and server environments', () => {
		const plugin = getMarklessPlugin();
		const clientConfig: EnvironmentOptions = {
			build: {
				rolldownOptions: {
					output: { dir: 'dist/client' },
				},
			},
		};
		const serverConfig: EnvironmentOptions = {
			build: {
				rolldownOptions: {
					output: { dir: 'dist/server' },
				},
			},
		};

		expect(callConfigEnvironment(plugin, 'client', clientConfig)).toMatchObject({
			build: {
				rolldownOptions: {
					output: {
						dir: 'dist/client',
						entryFileNames: 'build/chunk-[hash].js',
						chunkFileNames: 'build/chunk-[hash].js',
						hoistTransitiveImports: false,
					},
				},
			},
		});
		expect(callConfigEnvironment(plugin, 'ssr', serverConfig)).toMatchObject({
			build: {
				outDir: 'dist/server',
				rolldownOptions: {
					output: {
						dir: 'dist/server',
						entryFileNames: '[name].js',
						chunkFileNames: 'chunk-[hash].js',
						hoistTransitiveImports: false,
					},
				},
			},
		});
	});

	test('does not apply production output defaults while starting Vite dev server', () => {
		const plugin = getMarklessPlugin();
		callConfig(plugin, {}, { command: 'serve' });

		expect(
			callConfigEnvironment(plugin, 'client', {
				build: {
					rolldownOptions: {
						output: {
							codeSplitting: false,
						},
					},
				},
			}),
		).toBeUndefined();
	});

	test('disables Vite modulepreload only for client environment builds', () => {
		const plugin = getMarklessPlugin();

		expect(callConfigEnvironment(plugin, 'client', {})).toMatchObject({
			build: {
				modulePreload: false,
			},
		});
		expect(callConfigEnvironment(plugin, 'ssr', {})).toMatchObject({
			build: expect.not.objectContaining({
				modulePreload: false,
			}),
		});
	});

	test('adds the SSR TSUI artifact as a client symbol root', () => {
		const plugin = getMarklessPlugin();
		const config = {
			build: {
				rolldownOptions: {
					input: 'index.html',
				},
			},
			environments: {
				ssr: {
					build: {
						rolldownOptions: {
							input: 'src/App.tsui',
						},
					},
				},
			},
		};

		callConfig(plugin, config, { command: 'build' });

		expect(config.build.rolldownOptions.input).toEqual({
			index: 'index.html',
			symbols: 'src/App.tsui?markless-symbols',
		});
	});

	test('defaults SSR environment output from only the TSUI artifact input', () => {
		const plugin = getMarklessPlugin();

		expect(
			callConfigEnvironment(plugin, 'ssr', {
				build: {
					rolldownOptions: {
						input: 'src/root.tsui',
					},
				},
			}),
		).toMatchObject({
			build: {
				outDir: 'dist/server',
				rolldownOptions: {
					input: 'src/root.tsui',
					output: {
						entryFileNames: '[name].js',
						chunkFileNames: 'chunk-[hash].js',
						hoistTransitiveImports: false,
					},
				},
			},
		});
	});

	test('defaults custom server-like environments without requiring consumer config', () => {
		const plugin = getMarklessPlugin();

		expect(
			callConfigEnvironment(plugin, 'edge', {
				build: {
					rolldownOptions: {
						input: 'src/root.tsui',
					},
				},
			}),
		).toMatchObject({
			build: {
				outDir: 'dist/server',
				rolldownOptions: {
					input: 'src/root.tsui',
					output: {
						entryFileNames: '[name].js',
						chunkFileNames: 'chunk-[hash].js',
						hoistTransitiveImports: false,
					},
				},
			},
		});
	});

	test('leaves Nitro environment output owned by Nitro', () => {
		const plugin = getMarklessPlugin();
		const nitroConfig: EnvironmentOptions = {
			build: {
				rolldownOptions: {
					output: { entryFileNames: 'index.mjs' },
				},
			},
		};

		expect(callConfigEnvironment(plugin, 'nitro', nitroConfig)).toBeUndefined();
		expect(
			callOutputOptions(
				plugin,
				{ entryFileNames: 'index.mjs' },
				{ environment: { name: 'nitro', config: {} } },
			),
		).toEqual({ entryFileNames: 'index.mjs' });
	});

	test('dispatches output defaults by Vite environment context', () => {
		const plugin = getMarklessPlugin();
		const clientOutput = callOutputOptions(
			plugin,
			{ dir: 'dist/client' },
			createViteHookContext(),
		) as { codeSplitting?: { groups?: Array<{ name: string }> } };

		expect(clientOutput).toMatchObject({
			dir: 'dist/client',
			entryFileNames: 'build/chunk-[hash].js',
			chunkFileNames: 'build/chunk-[hash].js',
			hoistTransitiveImports: false,
		});
		expect(clientOutput.codeSplitting?.groups?.map((group) => group.name)).toEqual(
			expect.arrayContaining([
				'markless-resume-runtime',
				'markless-resume-branches',
				'markless-protocol-decode',
				'markless-runtime-graph-core',
				'markless-runtime',
			]),
		);
		expect(
			callOutputOptions(plugin, { dir: 'dist/server' }, createViteHookContext('server')),
		).toMatchObject({
			dir: 'dist/server',
			chunkFileNames: 'chunk-[hash].js',
			hoistTransitiveImports: false,
		});
		expect(
			callOutputOptions(
				plugin,
				{ entryFileNames: '[name].js' },
				createViteHookContext('client', { lib: true }),
			),
		).toEqual({
			entryFileNames: '[name].js',
		});
	});
});

const fixtureRoot = mkdtempSync(join(tmpdir(), 'markless-vite-config-'));
afterAll(() => rmSync(fixtureRoot, { recursive: true, force: true }));

function installedCoreRoot(name: string) {
	const root = join(fixtureRoot, name);
	mkdirSync(join(root, 'node_modules', '@markless', 'core'), { recursive: true });
	return root;
}

function linkedCoreRoot(name: string) {
	const root = join(fixtureRoot, name, 'app');
	const source = join(fixtureRoot, name, 'packages', 'core');
	mkdirSync(source, { recursive: true });
	mkdirSync(join(root, 'node_modules', '@markless'), { recursive: true });
	symlinkSync(source, join(root, 'node_modules', '@markless', 'core'), 'dir');
	return root;
}

function callTransformIndexHtml(plugin: ReturnType<typeof getMarklessPlugin>) {
	if (typeof plugin.transformIndexHtml !== 'function') {
		throw new Error('Expected a transformIndexHtml hook.');
	}
	return plugin.transformIndexHtml.call({} as never, '<html></html>', {} as never);
}

function getMarklessPlugin(options: Parameters<typeof markless>[0] = {}) {
	return getPlugin(markless(options), 'vite-plugin-markless') as ReturnType<
		typeof markless
	>[number] & {
		sharedDuringBuild?: boolean;
	};
}
