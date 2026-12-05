import { mkdir, mkdtemp, readFile, rm, symlink, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve } from 'pathe';
import { chromium, type Route } from '@playwright/test';
import { afterAll, beforeAll, describe, expect, test } from 'vitest';
import { launchBrowser } from '../../../../scripts/test-utils/browser.ts';
import { startBuiltServer, type BuiltServer } from '../../../../scripts/test-utils/built-server.ts';
import { marklessBuildManifestPath } from '../../../bundler/src/build/build-manifests.ts';
import {
	MARKLESS_BUNDLE_GRAPH,
	MARKLESS_BYTE_ATTRIBUTION,
} from '../../../bundler/src/build/chunking.ts';
import { parseBundleGraph } from '../../../bundler/src/build/preload-plan.ts';
import { clientAssetsManifestPath } from '../../src/vite/client-assets-manifest.ts';
import { buildFixture } from '../support/fixture-build.ts';

const packagesRoot = resolve(import.meta.dirname, '../../..');

const FILES = {
	'pages/index.tsrx': [
		'import { later, start } from "../lib/start.ts";',
		'export default function Home() @{',
		'\t<main>',
		'\t\t<canvas width="300" height="150" onVisible={() => start()} onClick={() => later()}></canvas>',
		'\t</main>',
		'}',
	],
	'lib/start.ts': [
		'export function start(): void {',
		'\tvoid import("./engine.ts").then((m) => console.log("engine", m.run()));',
		'}',
		'export function later(): void {',
		'\tvoid import("./other.ts").then((m) => console.log("other", m.other()));',
		'}',
	],
	'lib/engine.ts': [
		'import { useShared } from "./shared.ts";',
		'export function run(): number { return useShared() + 1; }',
	],
	'lib/other.ts': [
		'import { useShared } from "./shared.ts";',
		'export function other(): number { return useShared() + 2; }',
	],
	'lib/shared.ts': [
		'const words = Array.from({ length: 2000 }, (_, i) => `shared-${i}`);',
		'export function useShared(): number { return words.length; }',
	],
} as const;

type App = { readonly root: string; readonly server: BuiltServer };

async function buildApp(): Promise<App> {
	const root = await mkdtemp(join(tmpdir(), 'markless-dynamic-import-preload-'));
	await mkdir(join(root, 'pages'), { recursive: true });
	await mkdir(join(root, 'lib'), { recursive: true });
	await mkdir(join(root, 'node_modules/@markless'), { recursive: true });
	for (const name of ['core', 'router'])
		await symlink(join(packagesRoot, name), join(root, 'node_modules/@markless', name), 'dir');
	for (const [file, lines] of Object.entries(FILES))
		await writeFile(join(root, file), lines.join('\n'));
	await buildFixture({ root });
	return {
		root,
		server: await startBuiltServer(join(root, '.output/server/index.mjs'), { cwd: root }),
	};
}

async function buildFacts(app: App) {
	const publicDir = join(app.root, '.output/public');
	const manifest = JSON.parse(await readFile(clientAssetsManifestPath(publicDir), 'utf8')) as {
		readonly routes: { readonly ssr: Record<string, readonly string[]> };
	};
	const attribution = JSON.parse(
		await readFile(marklessBuildManifestPath(publicDir, MARKLESS_BYTE_ATTRIBUTION), 'utf8'),
	) as {
		readonly chunks: Record<
			string,
			{ readonly modules: ReadonlyArray<[string, string, number]> }
		>;
	};
	const graph = parseBundleGraph(
		JSON.parse(
			await readFile(marklessBuildManifestPath(publicDir, MARKLESS_BUNDLE_GRAPH), 'utf8'),
		),
	);
	const chunkOf = (moduleId: string) =>
		Object.entries(attribution.chunks).find(([, chunk]) =>
			chunk.modules.some(([, id]) => id === moduleId),
		)?.[0];
	const staticClosure = (name: string) => {
		const reached = new Set<string>();
		const pending = [name];
		while (pending.length) {
			for (const dep of graph.get(pending.pop()!)?.deps ?? []) {
				if (dep.kind !== 'static' || reached.has(dep.name)) continue;
				reached.add(dep.name);
				pending.push(dep.name);
			}
		}
		return reached;
	};
	return {
		landing: new Set(
			manifest.routes.ssr['pages/index.tsrx']!.map((href) => href.split('/').pop()!),
		),
		chunkOf,
		staticClosure,
	};
}

describe('a handler that import()s a module with static imports of its own', () => {
	let app: App | undefined;
	beforeAll(async () => {
		app = await buildApp();
	}, 240_000);
	afterAll(async () => {
		await app?.server.close();
		if (app) await rm(app.root, { recursive: true, force: true });
	});

	test('the imported chunk shares a static dependency the landing page does not load', async () => {
		const facts = await buildFacts(app!);
		const engine = facts.chunkOf('lib/engine.ts')!;
		expect(engine).toBeDefined();
		expect(
			[...facts.staticClosure(engine)].filter((name) => !facts.landing.has(name)),
		).not.toEqual([]);
	});

	test('every chunk the imported chunk statically needs is requested before the imported chunk arrives', async () => {
		const facts = await buildFacts(app!);
		const engine = facts.chunkOf('lib/engine.ts')!;
		const needed = [...facts.staticClosure(engine)].filter((name) => !facts.landing.has(name));
		const browser = await launchBrowser(chromium);
		let release!: () => void;
		const held = new Promise<void>((resolve) => (release = resolve));
		try {
			const tab = await browser.newPage();
			const requested = new Set<string>();
			tab.on('request', (request) =>
				requested.add(new URL(request.url()).pathname.split('/').pop()!),
			);
			let engineRequested!: () => void;
			const engineSeen = new Promise<void>((resolve) => (engineRequested = resolve));
			await tab.route(`**/build/${engine}`, async (route: Route) => {
				engineRequested();
				await held;
				await route.continue();
			});
			const logs: string[] = [];
			tab.on('console', (message) => logs.push(message.text()));
			await tab.goto(app!.server.origin, { waitUntil: 'load' });
			await engineSeen;
			// While the engine chunk is held, its own static imports are already on the wire.
			await expect
				.poll(() => needed.filter((name) => !requested.has(name)), { timeout: 5000 })
				.toEqual([]);
			release();
			await expect.poll(() => logs.some((text) => text.startsWith('engine'))).toBe(true);
		} finally {
			release();
			await browser.close();
		}
	}, 30_000);
});
