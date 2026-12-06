import { mkdir, mkdtemp, readFile, rm, symlink, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve } from 'pathe';
import { chromium } from '@playwright/test';
import { afterAll, beforeAll, describe, expect, test } from 'vitest';
import { launchBrowser } from '../../../../scripts/test-utils/browser.ts';
import { startBuiltServer, type BuiltServer } from '../../../../scripts/test-utils/built-server.ts';
import { marklessBuildManifestPath } from '../../../bundler/src/build/build-manifests.ts';
import { MARKLESS_BYTE_ATTRIBUTION } from '../../../bundler/src/build/chunking.ts';
import { clientAssetsManifestPath } from '../../src/vite/client-assets-manifest.ts';
import { buildFixture } from '../support/fixture-build.ts';

const packagesRoot = resolve(import.meta.dirname, '../../..');
const ROWS = Array.from(
	{ length: 300 },
	(_, row) =>
		`<li><span>Entry ${row} the closed drawer lists</span><button type="button">Pick ${row}</button></li>`,
).join('');

const PAGE = [
	'import { state } from "@markless/core";',
	'export default function Home() @{',
	'\tlet open = state(false);',
	'\tlet seen = state(0);',
	'\t<main>',
	'\t\t<button type="button" data-toggle onClick={() => (open = !open)}>Toggle drawer</button>',
	'\t\t<output data-seen onVisible={() => (seen = seen + 1)}>{seen}</output>',
	'\t\t<img src="/held.png" alt="" />',
	`\t\t@if (open) { <section data-drawer><ul>${ROWS}</ul></section> }`,
	'\t</main>',
	'}',
];

type App = { readonly root: string; readonly server: BuiltServer };

async function buildApp(): Promise<App> {
	const root = await mkdtemp(join(tmpdir(), 'markless-closed-arm-preload-'));
	await mkdir(join(root, 'pages'), { recursive: true });
	await mkdir(join(root, 'node_modules/@markless'), { recursive: true });
	for (const name of ['core', 'router'])
		await symlink(join(packagesRoot, name), join(root, 'node_modules/@markless', name), 'dir');
	await writeFile(join(root, 'pages/index.tsrx'), PAGE.join('\n'));
	await buildFixture({ root });
	return {
		root,
		server: await startBuiltServer(join(root, '.output/server/index.mjs'), { cwd: root }),
	};
}

async function buildFacts(app: App) {
	const publicDir = join(app.root, '.output/public');
	const manifest = JSON.parse(await readFile(clientAssetsManifestPath(publicDir), 'utf8')) as {
		readonly routes: {
			readonly ssr: Record<string, readonly string[]>;
			readonly idle?: Record<string, readonly string[]>;
		};
	};
	const attribution = JSON.parse(
		await readFile(marklessBuildManifestPath(publicDir, MARKLESS_BYTE_ATTRIBUTION), 'utf8'),
	) as {
		readonly chunks: Record<
			string,
			{ readonly modules: ReadonlyArray<[string, string, number]> }
		>;
	};
	return {
		landing: manifest.routes.ssr['pages/index.tsrx']!.map((href) => href.split('/').pop()!),
		idle: (manifest.routes.idle?.['pages/index.tsrx'] ?? []).map((href) =>
			href.split('/').pop()!,
		),
		chunkOf: (moduleId: string) =>
			Object.entries(attribution.chunks).find(([, chunk]) =>
				chunk.modules.some(([, id]) => id === moduleId),
			)?.[0],
	};
}

// The branch's symbol, read from the view the server sent.
async function branchSymbolModule(app: App): Promise<string> {
	const browser = await launchBrowser(chromium);
	try {
		const tab = await browser.newPage();
		await tab.goto(app.server.origin, { waitUntil: 'load' });
		const view = JSON.parse(
			(await tab.textContent('script[type="markless/view"]')) ?? '{}',
		) as { readonly branches?: ReadonlyArray<{ readonly symbolId?: string }> };
		const symbolId = view.branches?.[0]?.symbolId;
		expect(symbolId).toBeDefined();
		return `virtual:markless:symbol:pages/index.tsrx:${symbolId}`;
	} finally {
		await browser.close();
	}
}

describe('a page whose @if arm starts closed', () => {
	let app: App | undefined;
	beforeAll(async () => {
		app = await buildApp();
	}, 240_000);
	afterAll(async () => {
		await app?.server.close();
		if (app) await rm(app.root, { recursive: true, force: true });
	});

	test("the head does not preload the arm's templates; the route's idle files list them", async () => {
		const facts = await buildFacts(app!);
		const armChunk = facts.chunkOf(await branchSymbolModule(app!));
		expect(armChunk).toBeDefined();
		expect(facts.landing).not.toContain(armChunk);
		expect(facts.idle).toContain(armChunk);
	});

	test('the arm opens on the first press after the page settles, fetching no script for it', async () => {
		const browser = await launchBrowser(chromium);
		try {
			const tab = await browser.newPage();
			await tab.goto(app!.server.origin, { waitUntil: 'networkidle' });
			const afterPress: string[] = [];
			tab.on('request', (request) => {
				if (request.resourceType() === 'script')
					afterPress.push(new URL(request.url()).pathname);
			});
			await tab.click('[data-toggle]');
			await expect.poll(() => tab.locator('[data-drawer] li').count()).toBe(300);
			expect(afterPress).toEqual([]);
		} finally {
			await browser.close();
		}
	});

	test('the page preloads the arm low priority after first contentful paint, before it finishes loading', async () => {
		const facts = await buildFacts(app!);
		const browser = await launchBrowser(chromium);
		let release = () => {};
		try {
			const tab = await browser.newPage();
			const held = new Promise<void>((resolve) => (release = resolve));
			await tab.route('**/held.png', async (route) => {
				await held;
				await route.fulfill({ status: 404 });
			});
			const requested: string[] = [];
			tab.on('request', (request) => requested.push(new URL(request.url()).pathname));
			await tab.goto(app!.server.origin, { waitUntil: 'domcontentloaded' });
			const fetchedIdle = () =>
				facts.idle.filter((file) => requested.some((path) => path.endsWith(`/${file}`)));
			await expect.poll(fetchedIdle).toEqual(facts.idle);
			const page = await tab.evaluate((idle) => {
				const paint = performance.getEntriesByName('first-contentful-paint')[0]!.startTime;
				const starts = performance
					.getEntriesByType('resource')
					.filter((entry) => idle.some((file) => entry.name.endsWith(`/${file}`)))
					.map((entry) => entry.startTime);
				const links = [...document.head.querySelectorAll<HTMLLinkElement>('link[rel=modulepreload]')]
					.filter((link) => idle.some((file) => link.href.endsWith(`/${file}`)))
					.map((link) => link.fetchPriority);
				return { afterPaint: starts.every((start) => start > paint), links, ready: document.readyState };
			}, facts.idle);
			expect(page).toEqual({
				afterPaint: true,
				links: facts.idle.map(() => 'low'),
				ready: expect.not.stringMatching(/^complete$/),
			});
		} finally {
			release();
			await browser.close();
		}
	});
});
