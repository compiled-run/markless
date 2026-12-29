// Publish-shape guard for the npm release set. Asserts that every release
// package carries publishConfig fields that pnpm rewrites at publish time
// (dist-targeting exports, files, bin) and — when `vp pack` output exists —
// that every published exports target exists on disk and the core root entry
// stays node-free after packing.
import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { createRequire } from 'node:module';
import { basename, matchesGlob, relative, resolve } from 'node:path';
import { describe, expect, test } from 'vitest';
import {
	isMarklessSourceFile,
	MARKLESS_SOURCE_ENDING_PATTERN,
} from '../../packages/compiler/src/source-files.ts';
import rootConfig from '../../vite.config.ts';
import { dependencyProblem, releasePackages } from './release-packages.mjs';

const repoRoot = resolve(import.meta.dirname, '../..');

// Derived, never restated. This file used to carry an eight-name literal — the
// third copy of the release set — and a copy like it is exactly how
// `verify-publish-ready.mjs --all` silently stopped covering
// @markless/analyzer.
const releasePackageEntries = releasePackages();
const releasePackagesByName = new Map(releasePackageEntries.map((entry) => [entry.name, entry]));

type ExportTarget = string | { readonly [condition: string]: ExportTarget | undefined };

type PackageManifest = {
	readonly name?: string;
	readonly version?: string;
	readonly private?: boolean;
	readonly license?: string;
	readonly files?: readonly string[];
	readonly types?: string;
	readonly exports?: Record<string, ExportTarget>;
	readonly bin?: Record<string, string>;
	readonly scripts?: Record<string, string>;
	readonly dependencies?: Record<string, string>;
	readonly peerDependencies?: Record<string, string>;
	readonly peerDependenciesMeta?: Record<string, { readonly optional?: boolean }>;
	readonly repository?: { readonly url?: string; readonly directory?: string };
	readonly publishConfig?: {
		readonly access?: string;
		readonly provenance?: boolean;
		readonly marklessShipsSource?: boolean;
		readonly marklessBrowserEntries?: readonly string[];
		readonly types?: string;
		readonly exports?: Record<string, ExportTarget>;
		readonly bin?: Record<string, string>;
	};
};

function readManifest(packageName: string): PackageManifest {
	const entry =
		releasePackagesByName.get(packageName) ??
		releasePackagesByName.get(`@markless/${packageName}`);
	if (entry === undefined) throw new Error(`release package ${packageName} not found`);
	return JSON.parse(readFileSync(entry.manifestPath, 'utf8')) as PackageManifest;
}

/**
 * Every string leaf under an exports target, whatever conditions wrap it.
 * Reading only `types`/`default` skipped `require` entries, so a CommonJS
 * export could point at a file no build produced and still pass. Mirrors
 * `verify-publish-ready.mjs`.
 */
function targetPaths(target: ExportTarget): string[] {
	if (typeof target === 'string') {
		return [target];
	}
	return Object.values(target)
		.filter((value): value is ExportTarget => value !== undefined)
		.flatMap(targetPaths);
}

/**
 * A TypeScript declaration file. `.d.cts` is the correct extension for the
 * declarations of a CommonJS entry inside a `"type": "module"` package;
 * naming it `.d.ts` there would declare it ESM-flavoured and misresolve.
 */
function isDeclarationTarget(path: string): boolean {
	return /\.d\.(?:c|m)?ts$/.test(path);
}

/**
 * Expands a published exports target against the matching source glob so
 * `./dist/fns/*.js` is checked once per real `./src/fns/*.ts` module.
 */
function expandPublishedTargets(
	packageDir: string,
	packageName: string,
	subpath: string,
	sourceTarget: ExportTarget,
	publishedTarget: ExportTarget,
): string[] {
	const published = targetPaths(publishedTarget);
	if (!subpath.includes('*')) {
		return published;
	}
	const sourcePattern = targetPaths(sourceTarget)[0];
	if (sourcePattern === undefined || !sourcePattern.includes('*')) {
		throw new Error(`${packageName}: glob subpath ${subpath} has no source glob to expand`);
	}
	const [sourceDirPart] = sourcePattern.split('*');
	const sourceDir = resolve(packageDir, sourceDirPart ?? '');
	const stems = readdirSync(sourceDir)
		.filter((file) => file.endsWith('.ts'))
		.map((file) => file.slice(0, -'.ts'.length));
	return stems.flatMap((stem) => published.map((path) => path.replaceAll('*', stem)));
}

/** Whether a published export answers `subpath`: by its own name, or by a `*` one whose source file is there. */
function publishesSubpath(packageName: string, subpath: string): boolean {
	const { exports: sources = {}, publishConfig } = readManifest(packageName);
	const published = Object.keys(publishConfig?.exports ?? {});
	if (published.includes(subpath)) return true;
	const glob = published.find((key) => key.includes('*') && matchesGlob(subpath, key));
	if (!glob) return false;
	const [before = ''] = glob.split('*');
	const stem = subpath.slice(before.length, subpath.length - (glob.length - before.length - 1));
	const { packageDir } = releasePackagesByName.get(packageName)!;
	return targetPaths(sources[glob] ?? {}).some((path) =>
		existsSync(resolve(packageDir, path.replaceAll('*', stem))),
	);
}

function staticImportSpecifiers(code: string): string[] {
	const specifiers: string[] = [];
	const importPattern = /(?:from\s*|^import\s*|\bimport\()\s*['"]([^'"]+)['"]/gm;
	for (const match of code.matchAll(importPattern)) {
		const specifier = match[1];
		if (specifier !== undefined) {
			specifiers.push(specifier);
		}
	}
	return specifiers;
}

const SOURCE_FILE = new RegExp(`\\.(?:[cm]?[jt]s|${MARKLESS_SOURCE_ENDING_PATTERN})$`);
const TEST_FILE = /\.(?:test|spec)\.[cm]?[jt]sx?$/;

/** The source files that reach the tarball: src minus tests and the manifest's `!` file patterns. */
function publishedSourceFiles(packageDir: string, manifest: PackageManifest): string[] {
	const excluded = (manifest.files ?? [])
		.filter((pattern) => pattern.startsWith('!'))
		.flatMap((pattern) => [pattern.slice(1), `${pattern.slice(1)}/**`]);
	const walk = (dir: string): string[] =>
		readdirSync(dir, { withFileTypes: true }).flatMap((dirent) => {
			const path = resolve(dir, dirent.name);
			if (dirent.isDirectory()) return walk(path);
			const rel = relative(packageDir, path);
			if (!SOURCE_FILE.test(rel) || TEST_FILE.test(rel)) return [];
			return excluded.some((pattern) => matchesGlob(rel, pattern)) ? [] : [path];
		});
	const src = resolve(packageDir, 'src');
	return existsSync(src) ? walk(src) : [];
}

type EditorTsconfig = {
	readonly contentMappers?: ReadonlyArray<{ readonly package?: string }>;
	readonly tsrx?: { readonly compiler?: string };
};

const namesPackage = (specifier: string | undefined, name: string) =>
	specifier === name || specifier?.startsWith(`${name}/`) === true;

/**
 * A shipped tsconfig.json resolves its content mapper and `.tsui` compiler from the package, and the editor TypeScript
 * that compiler makes of each published `.tsui` file imports from the package too, so those count as uses of a peer.
 */
async function editorConfigUsers(
	packageDir: string,
	manifest: PackageManifest,
	peer: string,
): Promise<string[]> {
	if (!manifest.files?.includes('tsconfig.json')) return [];
	const tsconfigPath = resolve(packageDir, 'tsconfig.json');
	const tsconfig = JSON.parse(readFileSync(tsconfigPath, 'utf8')) as EditorTsconfig;
	const compiler = tsconfig.tsrx?.compiler;
	const named = [...(tsconfig.contentMappers ?? []).map((mapper) => mapper.package), compiler];
	if (named.some((specifier) => namesPackage(specifier, peer))) return [tsconfigPath];
	const tsrxFile = publishedSourceFiles(packageDir, manifest).find((path) =>
		isMarklessSourceFile(path),
	);
	if (!compiler || !tsrxFile) return [];
	const editor = (await import(createRequire(tsconfigPath).resolve(compiler))) as {
		compileToVolarMappings(source: string, filename: string): { code: string };
	};
	const { code } = editor.compileToVolarMappings(readFileSync(tsrxFile, 'utf8'), tsrxFile);
	const escaped = peer.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
	const jsxSource = new RegExp(`@jsxImportSource\\s+${escaped}(?![\\w/-])`).test(code);
	return jsxSource || importsPackage(code, peer) ? [tsrxFile] : [];
}

function importsPackage(source: string, name: string): boolean {
	const escaped = name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
	return new RegExp(
		`(?:from\\s*|import\\s*\\(\\s*|require\\s*\\(\\s*|import\\s+)['"]${escaped}(?:/[^'"]*)?['"]`,
	).test(source);
}

describe('publish manifest shape', () => {
	// every release package must share the core package's version; the number
	// itself is owned by the release process, not this test
	const releaseVersion = readManifest('core').version;
	test('release version is a concrete semver', () => {
		expect(releaseVersion).toMatch(/^\d+\.\d+\.\d+(?:-[0-9A-Za-z.-]+)?$/);
	});
	for (const entry of releasePackageEntries) {
		const packageName = entry.name;
		test(`${packageName} carries publishable fields`, () => {
			const manifest = readManifest(packageName);
			expect(manifest.private, `${packageName} must not be private`).toBeUndefined();
			expect(manifest.version, `${packageName} version`).toBe(releaseVersion);
			expect(manifest.license, `${packageName} license`).toBe('MIT');
			expect(manifest.publishConfig?.access, `${packageName} access`).toBe('public');
			expect(manifest.publishConfig?.provenance, `${packageName} provenance`).toBe(true);
			expect(manifest.repository?.url, `${packageName} repository.url`).toBeTypeOf('string');
			expect(manifest.repository?.directory, `${packageName} repository.directory`).toBe(
				entry.directory,
			);
			if (
				manifest.types !== undefined &&
				manifest.publishConfig?.marklessShipsSource !== true
			) {
				expect(manifest.publishConfig?.types, `${packageName} published types`).toMatch(
					/^\.\/dist\//,
				);
			}
			if (manifest.publishConfig?.marklessShipsSource === true) {
				expect(
					manifest.files,
					`${packageName} ships src (source-shipped package)`,
				).toContain('src');
			} else {
				expect(manifest.files, `${packageName} files field`).toContain('dist');
				expect(
					manifest.files,
					`${packageName} must not ship TypeScript source`,
				).not.toContain('src');
			}
			expect(
				manifest.scripts?.prepublishOnly,
				`${packageName} prepublishOnly guard`,
			).toContain('verify-publish-ready.mjs');
		});

		test(`${packageName} publishConfig.exports mirrors its complete dev exports surface`, () => {
			const manifest = readManifest(packageName);
			const devExports = manifest.exports ?? {};
			const publishedExports = manifest.publishConfig?.exports;
			expect(publishedExports, `${packageName} publishConfig.exports`).toBeDefined();
			expect(Object.keys(publishedExports ?? {}).sort()).toEqual(
				Object.keys(devExports).sort(),
			);
			for (const [subpath, target] of Object.entries(publishedExports ?? {})) {
				const paths = targetPaths(target);
				const distBacked = paths.some((path) => path.startsWith('./dist/'));
				if (manifest.publishConfig?.marklessShipsSource === true && !distBacked) {
					expect(paths, `${packageName} ${subpath} source targets`).toEqual(
						targetPaths(devExports[subpath] ?? {}),
					);
				} else {
					for (const path of paths) {
						expect(
							path.startsWith('./dist/'),
							`${packageName} ${subpath} -> ${path} must target ./dist`,
						).toBe(true);
					}
					expect(
						paths.some(isDeclarationTarget),
						`${packageName} ${subpath} needs a types target`,
					).toBe(true);
				}
			}
		});

		test(`${packageName} workspace dependencies stay on the workspace protocol`, () => {
			const manifest = readManifest(packageName);
			for (const [dependency, range] of Object.entries(manifest.dependencies ?? {})) {
				const problem = dependencyProblem(dependency, range);
				expect(problem, `${packageName}: ${problem}`).toBeNull();
			}
		});
	}

	test('a package of this repo needs workspace:, one released elsewhere is pinned by version', () => {
		expect(dependencyProblem('@markless/core', 'workspace:*')).toBeNull();
		expect(dependencyProblem('@markless/core', '0.27.0')).toContain('workspace: protocol');
		expect(dependencyProblem('@markless/yuku', '0.11.0')).toBeNull();
		expect(dependencyProblem('pathe', 'link:../pathe')).toContain('would not resolve');
	});

	// The router vite plugin serves these files as APP-CONTEXT virtual entries:
	// the consumer app's vite compiles them so import.meta.glob('/pages/**')
	// resolves against the app root. They must ship as source .ts inside the
	// tarball, and every import they carry must survive leaving the monorepo
	// (package specifiers that resolve through publishConfig.exports — never
	// ../.. paths into unshipped src/). The full proof is the router-app
	// tarball-consumer build in the release runbook; this is the cheap static
	// form that runs on every test pass.
	test('a published `*` export answers for the files its folder has, and for no other', () => {
		expect(publishesSubpath('@markless/web', './shared-swap')).toBe(true);
		expect(publishesSubpath('@markless/web', './fns/build-file-gone')).toBe(true);
		expect(publishesSubpath('@markless/web', './fns/no-such-file')).toBe(false);
		expect(publishesSubpath('@markless/web', './no-such-file')).toBe(false);
	});

	describe('router vite-plugin app-context entries survive publishing', () => {
		const routerDir = resolve(repoRoot, 'packages', 'router');
		const entriesDir = resolve(routerDir, 'src/vite/entries');
		const pluginSource = readFileSync(resolve(routerDir, 'src/vite/index.ts'), 'utf8');
		const requestedEntryFiles = [
			...new Set(
				[
					...(pluginSource.match(/virtualEntryFiles = \{[^}]*\}/)?.[0] ?? '').matchAll(
						/'([\w-]+\.ts)'/g,
					),
				].map((match) => match[1]),
			),
		];

		test('the entries directory ships in the tarball and holds every requested entry', () => {
			expect(readManifest('router').files).toContain('src/vite/entries');
			// Sanity floor: the extraction regex must keep finding the plugin's map.
			expect(requestedEntryFiles.length).toBeGreaterThanOrEqual(5);
			for (const fileName of requestedEntryFiles) {
				expect(
					existsSync(resolve(entriesDir, fileName ?? '')),
					`router entry ${fileName} missing from src/vite/entries`,
				).toBe(true);
			}
		});

		test('entry imports are package or virtual specifiers that resolve when published', () => {
			for (const fileName of readdirSync(entriesDir)) {
				if (!fileName.endsWith('.ts')) continue;
				const code = readFileSync(resolve(entriesDir, fileName), 'utf8');
				for (const specifier of staticImportSpecifiers(code)) {
					expect(
						specifier.startsWith('.'),
						`entries/${fileName} imports '${specifier}' relatively — unresolvable outside the monorepo`,
					).toBe(false);
					if (!specifier.startsWith('@markless/')) continue;
					const [, packageName, ...rest] = specifier.split('/');
					const subpath = rest.length === 0 ? '.' : `./${rest.join('/')}`;
					expect(
						publishesSubpath(`@markless/${packageName ?? ''}`, subpath),
						`entries/${fileName} imports '${specifier}' but @markless/${packageName} publishes no ${subpath} export`,
					).toBe(true);
				}
			}
		});
	});

	// npm checks an optional peer's range too: when another package pulls a version outside it,
	// the consumer's install fails with ERESOLVE, so a peer nothing published imports is dropped.
	for (const entry of releasePackageEntries) {
		const manifest = readManifest(entry.name);
		for (const peer of Object.keys(manifest.peerDependencies ?? {})) {
			test(`${entry.name} imports its peer ${peer} from a published file`, async () => {
				const importers = publishedSourceFiles(entry.packageDir, manifest).filter((path) =>
					importsPackage(readFileSync(path, 'utf8'), peer),
				);
				importers.push(...(await editorConfigUsers(entry.packageDir, manifest, peer)));
				expect(
					importers,
					`${entry.name} declares peer ${peer} but no published file imports it; remove the peer`,
				).not.toEqual([]);
			});
		}
	}

	test('create-markless bin is rewritten to a dist file and ships templates', () => {
		const manifest = readManifest('create-markless');
		const publishedBin = manifest.publishConfig?.bin?.['create-markless'];
		expect(publishedBin, 'cli publishConfig.bin').toBeDefined();
		expect(publishedBin?.startsWith('./dist/')).toBe(true);
		expect(manifest.files).toContain('templates');
	});
});

// Requires fresh `vp pack` output. Skipped when dist is absent or older than its package's
// sources (CI runs `vp test` without packing; a stale local dist describes other code); the
// prepublishOnly guard re-enforces this fail-closed at publish time.
function fileTimes(dir: string): number[] {
	if (!existsSync(dir)) return [];
	return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
		if (entry.name === 'node_modules') return [];
		const path = resolve(dir, entry.name);
		return entry.isDirectory() ? fileTimes(path) : [statSync(path).mtimeMs];
	});
}

function packedDistIsFresh(packageDir: string): boolean {
	const dist = fileTimes(resolve(packageDir, 'dist'));
	if (dist.length === 0) return false;
	const sources = [
		...fileTimes(resolve(packageDir, 'src')),
		statSync(resolve(packageDir, 'package.json')).mtimeMs,
	];
	return Math.min(...dist) >= Math.max(...sources);
}

// Only what `vp pack` builds: a package with its own build script writes dist mid-run.
const packedEntries = releasePackageEntries.filter((entry) =>
	[rootConfig.pack ?? []].flat().some((pack) => resolve(pack.cwd ?? '.') === entry.packageDir),
);
const packedFresh = (packageName: string) =>
	packedEntries.some(
		(entry) => entry.name === packageName && packedDistIsFresh(entry.packageDir),
	);

describe('packed dist output (run `vp pack` first)', () => {
	for (const entry of packedEntries) {
		const packageName = entry.name;
		test.skipIf(!packedFresh(packageName))(
			`${packageName} publishConfig.exports targets exist after vp pack`,
			() => {
				const manifest = readManifest(packageName);
				const devExports = manifest.exports ?? {};
				for (const [subpath, target] of Object.entries(
					manifest.publishConfig?.exports ?? {},
				)) {
					const sourceTarget = devExports[subpath];
					expect(
						sourceTarget,
						`${packageName} ${subpath} has a dev export`,
					).toBeDefined();
					for (const path of expandPublishedTargets(
						entry.packageDir,
						packageName,
						subpath,
						sourceTarget as ExportTarget,
						target,
					)) {
						expect(
							existsSync(resolve(entry.packageDir, path)),
							`${packageName} ${subpath} -> ${path} missing from dist`,
						).toBe(true);
					}
				}
			},
		);
	}

	test.skipIf(!packedFresh('create-markless'))(
		'create-markless packed bin exists and keeps its shebang',
		() => {
			const manifest = readManifest('create-markless');
			const binPath = manifest.publishConfig?.bin?.['create-markless'];
			expect(binPath).toBeDefined();
			const absolute = resolve(repoRoot, 'packages', 'cli', binPath ?? '');
			expect(existsSync(absolute), `cli bin ${binPath} missing from dist`).toBe(true);
			expect(readFileSync(absolute, 'utf8').startsWith('#!')).toBe(true);
		},
	);

	test.skipIf(!packedFresh('@markless/router'))(
		'@markless/router packed vite plugin resolves entries where the tarball ships them',
		() => {
			// dist/vite.js resolves the app-context entries relative to the package
			// root; the literal must point at the shipped src/vite/entries directory.
			const code = readFileSync(
				resolve(repoRoot, 'packages', 'router', 'dist/vite.js'),
				'utf8',
			);
			expect(
				code.includes('src/vite/entries'),
				'dist/vite.js must resolve published entries under src/vite/entries',
			).toBe(true);
		},
	);

	test.skipIf(!packedFresh('@markless/core'))(
		'@markless/core packed root entry stays node-free and bundler-free',
		() => {
			const manifest = readManifest('core');
			const rootTarget = manifest.publishConfig?.exports?.['.'];
			const rootJs = targetPaths(rootTarget ?? {}).find((path) => path.endsWith('.js'));
			expect(rootJs, 'core root js target').toBeDefined();
			const code = readFileSync(resolve(repoRoot, 'packages', 'core', rootJs ?? ''), 'utf8');
			for (const specifier of staticImportSpecifiers(code)) {
				expect(specifier.startsWith('node:'), `core root entry imports ${specifier}`).toBe(
					false,
				);
				for (const forbidden of ['rolldown', 'vite', '@markless/bundler']) {
					expect(
						specifier === forbidden || specifier.startsWith(`${forbidden}/`),
						`core root entry imports ${specifier}`,
					).toBe(false);
				}
			}
		},
	);
});

// The dev server pre-bundles `marklessBrowserEntries`. An entry left out of it is found at the first
// click that needs it, and Vite then reloads the page over that click.
describe('every published entry is known to load in the browser from emitted code, or not to', () => {
	const EVERY_ENTRY = 'every entry';
	const NOT_FOUND_LATE: Readonly<Record<string, readonly string[] | typeof EVERY_ENTRY>> = {
		'@markless/core': [
			'./preload',
			'./rolldown',
			'./router/vite',
			'./runtime/render-to-string',
			'./vite',
			'./web/render-to-string',
		],
		'@markless/router': [
			'./nitro-types',
			'./vite',
			'./vite/route-href',
			'./vite/route-types',
			'./vite/runtime/cached-request-handler',
			'./vite/runtime/create-server-entry',
			'./vite/runtime/page-fetch',
			'./vite/runtime/request-handler',
		],
		'@markless/web': ['./packed-modules', './render-to-stream', './render-to-string'],
		// Only the source-shipped @markless/device imports it from outside a pre-bundled entry.
		'@markless/serializer': [
			'.',
			'./async-boundary-arm',
			'./compiled-records',
			'./decode',
			'./decode-client',
			'./native-view',
			'./protocol',
			'./protocol-global-events',
			'./protocol-validation',
			'./record-templates',
			'./render-data-hosts',
			'./resume-record-delta',
			'./resume-record-merge',
		],
		// Bundled inside the entries of @markless/web.
		'@markless/runtime': EVERY_ENTRY,
		'@markless/analyzer': EVERY_ENTRY,
		'@markless/bundler': EVERY_ENTRY,
		'@markless/cli': EVERY_ENTRY,
		'@markless/compiler': EVERY_ENTRY,
		'@markless/vitest-browser': EVERY_ENTRY,
		'create-markless': EVERY_ENTRY,
	};
	for (const { name } of releasePackageEntries) {
		const { publishConfig } = readManifest(name);
		if (publishConfig?.marklessShipsSource === true) continue;
		test(`${name}`, () => {
			const late = publishConfig?.marklessBrowserEntries ?? [];
			const others = NOT_FOUND_LATE[name] ?? [];
			if (others === EVERY_ENTRY) return expect(late).toEqual([]);
			expect([...late, ...others].sort()).toEqual(
				Object.keys(publishConfig?.exports ?? {}).sort(),
			);
		});
	}
});

// A published target no build step writes is only caught at publish time, after
// `vp pack` has already cleaned dist. Read the pack config instead: every dist
// target must come from an entry or a copied file.
describe('the pack config produces every published dist target', () => {
	const packConfigs = [rootConfig.pack ?? []].flat();
	for (const entry of releasePackageEntries) {
		const pack = packConfigs.find(
			(candidate) => resolve(candidate.cwd ?? '.') === entry.packageDir,
		);
		// A release package with no pack entry ships its dist from its own build script.
		if (pack === undefined) continue;
		test(`${entry.name} builds or copies every published dist target`, () => {
			const produced = new Set<string>();
			for (const stem of Object.keys(pack.entry ?? {})) {
				produced.add(`./dist/${stem}.js`);
				produced.add(`./dist/${stem}.d.ts`);
			}
			for (const copied of [pack.copy ?? []].flat()) {
				const from = typeof copied === 'string' ? copied : copied.from;
				for (const path of [from].flat()) produced.add(`./dist/${basename(path)}`);
			}
			const manifest = readManifest(entry.name);
			const published = [
				...Object.values(manifest.publishConfig?.exports ?? {}).flatMap(targetPaths),
				...Object.values(manifest.publishConfig?.bin ?? {}),
				manifest.publishConfig?.types ?? '',
			];
			for (const path of published) {
				if (!path.startsWith('./dist/') || path.includes('*')) continue;
				expect(
					produced,
					`${entry.name} publishes ${path}, which no pack step writes`,
				).toContain(path);
			}
		});
	}
});
