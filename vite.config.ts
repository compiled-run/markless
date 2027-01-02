import { readFileSync, readdirSync } from 'node:fs';
import { resolve as pathResolve } from 'node:path';
import { defineConfig } from 'vite-plus';
import type { PackUserConfig } from 'vite-plus/pack';
import { entryTypesPlugin, NO_ENTRY_TYPES } from './scripts/release/entry-types.ts';
import {
	packedModulesPlugin,
	publishedDependencyFilesPlugin,
} from './scripts/release/packed-modules.ts';

import { UnitSequencer } from './scripts/ci/unit-shards.ts';
import { useNodeCompileCache } from './scripts/test-utils/node-compile-cache.ts';
import { vitestInstallCacheKey } from './scripts/test-utils/vitest-install-cache-key.ts';

// Tests that build router apps and drive Chromium for the native ladder and the yardstick apps: their own lane (mobile-hosts.yml), not the unit shards.
const NATIVE_WEB_TESTS = [
	'packages/mobile/test/apps/ladder-web.test.ts',
	'packages/mobile/test/apps/apps-web.test.ts',
];

// Tests of the compiler's own caches and parse counts: each needs a process no other file has compiled in.
const COMPILER_CACHE_TESTS = ['perf', 'parse-cache'];

// Per-package pack configs (QDS buildOrder shape): each package builds from
// its own directory into its own ./dist so publishConfig.exports can target
// dist files that live inside the published package.

type PackageManifest = {
	dependencies?: Record<string, string>;
	peerDependencies?: Record<string, string>;
	devDependencies?: Record<string, string>;
};

const rootDir = import.meta.dirname;
useNodeCompileCache(rootDir);
const packageDir = (packageName: string) => pathResolve(rootDir, 'packages', packageName);

const readPackageManifest = (packageName: string): PackageManifest =>
	JSON.parse(
		readFileSync(pathResolve(packageDir(packageName), 'package.json'), 'utf-8'),
	) as PackageManifest;

const nodeBuiltinImportPattern = /^node:.*$/;

const escapeForRegExp = (value: string) => value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

// Matches the package itself and any subpath import of it (e.g. `vite` and
// `vite/module-runner`), so dependencies stay external instead of being
// bundled as private copies.
const packageImportPattern = (packageName: string) =>
	new RegExp(`^${escapeForRegExp(packageName)}(/.*)?$`);

const dependencyImportPatterns = (dependencies: Record<string, string> = {}) =>
	Object.keys(dependencies).map(packageImportPattern);

// QDS externalPackageImports: read the package's own manifest so every
// declared dependency (including @markless/* workspace deps) is externalized.
const externalPackageImports = (packageName: string, options?: { devDependencies?: boolean }) => {
	const manifest = readPackageManifest(packageName);
	return [
		nodeBuiltinImportPattern,
		...dependencyImportPatterns(manifest.dependencies),
		...dependencyImportPatterns(manifest.peerDependencies),
		...(options?.devDependencies ? dependencyImportPatterns(manifest.devDependencies) : []),
	];
};

// The packer picks TypeScript's own emitter only for a version that starts with 7.0, so it is named here.
const DECLARATIONS = {
	generator: 'tsgo',
	entry: NO_ENTRY_TYPES,
	tsgo: { path: pathResolve(rootDir, 'node_modules/typescript/bin/tsc') },
	tsconfig: pathResolve(rootDir, 'tsconfig.pack.json'),
} satisfies PackUserConfig['dts'];

const buildToolImportPatterns = ['rolldown', 'vite', 'vitest'].map(packageImportPattern);

const marklessPack = (options: {
	packageName: string;
	packageDirectory?: string;
	entry: Record<string, string>;
	platform?: 'neutral' | 'node';
	devDependencies?: boolean;
	dts?: { eager: true };
	copy?: PackUserConfig['copy'];
	plugins?: PackUserConfig['plugins'];
}): PackUserConfig => ({
	name: `@markless/${options.packageName}`,
	cwd: packageDir(options.packageDirectory ?? options.packageName),
	entry: options.entry,
	format: ['esm'],
	outDir: './dist',
	platform: options.platform ?? 'neutral',
	// ESM-only output: keep plain .js/.d.ts extensions even for the node
	// platform (cli) so publishConfig.exports stays uniform across packages.
	fixedExtension: false,
	dts: { ...DECLARATIONS, ...options.dts },
	clean: true,
	...(options.copy ? { copy: options.copy } : {}),
	plugins: [entryTypesPlugin(), options.plugins],
	deps: {
		neverBundle: [
			...buildToolImportPatterns,
			...externalPackageImports(options.packageDirectory ?? options.packageName, {
				devDependencies: options.devDependencies,
			}),
		],
		onlyBundle: false,
	},
});

// `./fns/*` is a glob export; enumerate the real modules so every published
// subpath has its own dist entry.
const webFnsEntries = Object.fromEntries(
	readdirSync(pathResolve(packageDir('web'), 'src/fns'))
		.filter((file) => file.endsWith('.ts'))
		.map((file) => [`fns/${file.slice(0, -'.ts'.length)}`, `./src/fns/${file}`]),
);

const buildOrder: PackUserConfig[] = [
	marklessPack({
		packageName: 'analyzer',
		entry: {
			index: './src/index.ts',
			playwright: './src/playwright.ts',
		},
	}),
	marklessPack({
		packageName: 'serializer',
		entry: {
			index: './src/index.ts',
			decode: './src/value-decode.ts',
			'decode-client': './src/value-decode-client.ts',
			protocol: './src/protocol.ts',
			'protocol-global-events': './src/protocol-global-events.ts',
			'protocol-validation': './src/protocol-validation-storage.ts',
			'record-templates': './src/protocol-record-templates.ts',
			'compiled-records': './src/compiled-records.ts',
			'render-data-hosts': './src/render-data-hosts.ts',
			'native-view': './src/native-view.ts',
			'native-device': './src/native-device.ts',
		},
	}),
	marklessPack({
		packageName: 'runtime',
		entry: {
			index: './src/index.ts',
			graph: './src/graph.ts',
			'graph-reconcile': './src/graph-reconcile.ts',
			'graph-async': './src/graph-async.ts',
			'graph-async-load': './src/graph-async-load.ts',
			'graph-async-refresh': './src/graph-async-refresh.ts',
			'graph-held': './src/graph-held.ts',
			'graph-kept': './src/graph-kept.ts',
			'graph-shared': './src/graph/shared.ts',
		},
	}),
	marklessPack({
		packageName: 'web',
		plugins: [
			packedModulesPlugin(pathResolve(packageDir('web'), 'src')),
			publishedDependencyFilesPlugin(packageDir('web')),
		],
		entry: {
			index: './src/index.ts',
			'dom-attribute': './src/dom-attribute.ts',
			'dom-journal': './src/dom-journal.ts',
			'dom-update': './src/dom-update.ts',
			'event-only-resume': './src/event-only-resume.ts',
			'event-only-lean/row': './src/event-only-lean/row.ts',
			'event-only-lean/scalar-core': './src/event-only-lean/scalar-core.ts',
			'event-only-lean/scalar-resume': './src/event-only-lean/scalar-resume.ts',
			'event-resume': './src/event-resume.ts',
			'inline/resumer': './src/inline/resumer.ts',
			'inline/sync-policy-core-lazy': './src/inline/sync-policy-core-lazy.ts',
			'held-script': './src/held-script.ts',
			'overlay-protocol': './src/overlay-protocol.ts',
			'packed-modules': './src/packed-modules.ts',
			payload: './src/payload.ts',
			render: './src/render.ts',
			'render-to-stream': './src/render-to-stream.ts',
			'render-to-string': './src/render-to-string.ts',
			resume: './src/payload-full.ts',
			...webFnsEntries,
			'resume-storage-free': './src/payload-full-storage-free.ts',
			'kept-swap': './src/kept-swap.ts',
			'shared-swap': './src/shared-swap.ts',
		},
	}),
	marklessPack({
		packageName: 'compiler',
		entry: {
			index: './src/index.ts',
			native: './src/native.ts',
			'module-code': './src/module-code.ts',
			'type-service': './src/type-service.ts',
			editor: './src/editor.ts',
			'editor-strict': './src/editor-strict.ts',
			'content-mapper': './src/content-mapper/host.ts',
			'source-files': './src/source-files.ts',
			frontmatter: './src/frontmatter.ts',
		},
		// The markup types behind `./jsx-runtime`.
		copy: [
			{
				from: [
					'./src/markless-tsrx.d.ts',
					'./src/element-attribute-names.generated.d.ts',
					'./src/global-event-types.generated.d.ts',
				],
			},
		],
	}),
	marklessPack({
		packageName: 'bundler',
		// The isolated-declarations emitter cannot type the web sources the prerender path bundles.
		dts: { eager: true },
		entry: {
			// Spawned by path at run time, so it ships as its own file beside the bundles that start it.
			'build-worker': './src/build-worker.ts',
			'client-build-process': './src/vite/client-build-process.ts',
			'build-time-setup-child': './src/build-time-setup/evaluate-child.ts',
			'stored-setup-runtime': './src/build-time-setup/stored-setup-runtime.ts',
			'dev-error': './src/dev-error/index.ts',
			'output-layout': './src/output-layout.ts',
			preload: './src/preload.ts',
			rolldown: './src/rolldown.ts',
			vite: './src/vite/index.ts',
		},
	}),
	marklessPack({
		packageName: 'router',
		dts: { eager: true },
		entry: {
			index: './src/index.ts',
			client: './src/client.ts',
			vite: './src/vite/index.ts',
			'vite/runtime/create-route-discovery': './src/vite/runtime/create-route-discovery.ts',
			'vite/runtime/mdx-route': './src/vite/runtime/mdx-route.ts',
			'vite/runtime/create-server-entry': './src/vite/runtime/create-server-entry.ts',
			'vite/runtime/page-fetch': './src/vite/runtime/page-fetch.ts',
			'vite/runtime/request-handler': './src/vite/runtime/request-handler.ts',
			'vite/runtime/cached-request-handler': './src/vite/runtime/cached-request-handler.ts',
			'vite/route-href': './src/vite/entries/route-href.ts',
			'vite/route-types': './src/vite/route-typegen.ts',
		},
		// The types behind `./nitro-types`.
		copy: [{ from: ['./src/nitro-types.d.ts'] }],
	}),
	marklessPack({
		packageName: 'core',
		entry: {
			index: './src/index.ts',
			'index.browser': './src/index.browser.ts',
			preload: './src/preload.ts',
			rolldown: './src/rolldown.ts',
			runtime: './src/runtime.ts',
			'runtime/dom-journal': './src/runtime/dom-journal.ts',
			'runtime/dom-update': './src/runtime/dom-update.ts',
			'runtime/event-only-resume': './src/runtime/event-only-resume.ts',
			'runtime/event-resume': './src/runtime/event-resume.ts',
			'runtime/render': './src/runtime/render.ts',
			'runtime/render-to-string': './src/runtime/render-to-string.ts',
			'runtime/resume': './src/runtime/resume.ts',
			router: './src/router.ts',
			'router/vite': './src/router/vite.ts',
			web: './src/web.ts',
			'web/dom-journal': './src/web/dom-journal.ts',
			'web/dom-update': './src/web/dom-update.ts',
			'web/event-only-resume': './src/web/event-only-resume.ts',
			'web/event-resume': './src/web/event-resume.ts',
			'web/render': './src/web/render.ts',
			'web/render-to-string': './src/web/render-to-string.ts',
			'web/resume': './src/web/resume.ts',
			vite: './src/vite.ts',
			'web/resume-storage-free': './src/web/resume-storage-free.ts',
		},
	}),
	marklessPack({
		packageName: 'cli',
		platform: 'node',
		entry: {
			index: './src/index.ts',
			node: './src/node.ts',
		},
	}),
	marklessPack({
		packageName: 'ui',
		packageDirectory: 'headless/components',
		platform: 'node',
		entry: {
			vite: './src/vite.ts',
		},
	}),
	marklessPack({
		packageName: 'vitest-browser',
		devDependencies: true,
		entry: {
			index: './src/index.ts',
			// Published as ./ssr-plugin. Its vite and vitest/node imports are
			// `import type` only, so the emitted JS pulls in no build tooling.
			'ssr-plugin': './src/ssr-plugin.ts',
			vitest: './src/vitest.ts',
		},
	}),
];

// CI's unit budget splits its memory peak by test file.
const unitBudgetSetup = process.env.MARKLESS_UNIT_BUDGET_FILES
	? ['scripts/ci/unit-budget-attribution.ts']
	: [];

export default defineConfig({
	staged: {
		'*': 'vp check --fix',
	},
	pack: buildOrder,
	test: {
		// Keep CPU available for the concurrent Chromium + Vite transform pipeline.
		maxWorkers: '50%',
		sequence: { sequencer: UnitSequencer },
		projects: [
			{
				plugins: [vitestInstallCacheKey()],
				test: {
					name: 'node',
					environment: 'node',
					include: [
						'packages/*/test/**/*.test.ts',
						'packages/headless/*/test/**/*.test.ts',
						'scripts/**/*.test.ts',
					],
					exclude: [
						'**/node_modules/**',
						'scripts/experiments/**/results/**',
						...NATIVE_WEB_TESTS,
						// The compiler project runs these.
						'packages/compiler/test/*.test.ts',
						`packages/compiler/test/!(${COMPILER_CACHE_TESTS.join('|')})/**`,
					],
					globalSetup: [
						'scripts/test-utils/run-temp-dir.ts',
						'scripts/test-utils/browser-broker-setup.ts',
					],
					setupFiles: ['scripts/ci/in-worker-build-slot.ts', ...unitBudgetSetup],
				},
			},
			{
				plugins: [vitestInstallCacheKey()],
				test: {
					name: 'compiler',
					environment: 'node',
					include: ['packages/compiler/test/**/*.test.ts'],
					exclude: [
						'**/node_modules/**',
						...COMPILER_CACHE_TESTS.map((dir) => `packages/compiler/test/${dir}/**`),
					],
					// Loading the compiler costs a file more than its tests do. Files that share a worker load it once.
					isolate: false,
					// Last: Vitest's main process keeps about 100 MB of these files, which the node project's largest builds need.
					sequence: { groupOrder: 1 },
					globalSetup: ['scripts/test-utils/run-temp-dir.ts'],
					setupFiles: ['scripts/test-utils/fresh-compiler-caches.ts', ...unitBudgetSetup],
				},
			},
			{
				plugins: [vitestInstallCacheKey()],
				test: {
					name: 'native-web',
					environment: 'node',
					include: [...NATIVE_WEB_TESTS],
					globalSetup: [
						'scripts/test-utils/run-temp-dir.ts',
						'scripts/test-utils/browser-broker-setup.ts',
					],
					setupFiles: ['scripts/ci/in-worker-build-slot.ts'],
				},
			},
			'packages/vitest-browser/vitest.config.ts',
			'packages/headless/components/vitest.config.ts',
		],
	},
	lint: {
		// No lint.options.typeCheck: vite-plus's checker disagrees with the tsc gate of
		// record (1253 vs 0) because it applies strict-family defaults and lints
		// outside this tsconfig's include/exclude. Raw tsc is the type gate.
		ignorePatterns: [
			'dist/**',
			'node_modules/**',
			'scripts/experiments/**/results/**',
			'.claude/**',
			'.cache/**',
			'website/public/**',
			'website/components/docs/playground/generated/**',
			// Type-check probes and deliberately unparsable inputs, not source.
			'packages/compiler/test/fixtures/typecheck/**',
			'demos/chained-async-comparison/**/routeTree.gen.ts',
			'packages/compiler/src/element-attribute-names.generated.d.ts',
			'packages/compiler/src/global-event-types.generated.d.ts',
			'packages/compiler/src/ast/global-event-types.generated.ts',
			// Written by packages/mobile/test/write-conformance.ts: the phone engine's text, which native-script.ts holds as strings.
			'packages/mobile/conformance/engine/**',
		],
		rules: {
			'no-restricted-imports': [
				'error',
				{
					paths: [
						{
							name: '@markless/ui',
							importNames: ['*'],
							allowTypeImports: true,
							message: "import { family } from '@markless/ui'",
						},
					],
					patterns: [
						{
							// The build plugin is the one sanctioned subpath; families come from the root.
							group: ['@markless/ui/*', '!@markless/ui/vite'],
							allowTypeImports: true,
							message: "import { family } from '@markless/ui'",
						},
					],
				},
			],
		},
	},
	fmt: {
		useTabs: true,
		tabWidth: 4,
		printWidth: 100,
		endOfLine: 'lf',
		singleQuote: true,
		ignorePatterns: [
			'dist/**',
			'node_modules/**',
			'scripts/experiments/**/results/**',
			'.claude/**',
			'.cache/**',
			'website/public/**',
			'website/components/docs/playground/generated/**',
			// Type-check probes and deliberately unparsable inputs, not source.
			'packages/compiler/test/fixtures/typecheck/**',
			// Tool-written: TanStack's route tree and the bench baselines are regenerated, not authored.
			'demos/chained-async-comparison/**/routeTree.gen.ts',
			'demos/benchmarks/baselines/**/*.json',
			'demos/chained-async-comparison/results/**',
			'packages/mobile/conformance/engine/**',
		],
	},
});
