import { mkdir, mkdtemp, realpath, rm, symlink, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'pathe';
import { chromium, type Browser, type Page } from '@playwright/test';
import { afterAll, beforeAll, describe, expect, test } from 'vitest';
import { launchBrowser } from '../../../../scripts/test-utils/browser.ts';
import { startBuiltServer, type BuiltServer } from '../../../../scripts/test-utils/built-server.ts';
import { buildFixture } from '../support/fixture-build.ts';
import { startFixtureDev, type FixtureDevServer } from '../support/fixture-dev.ts';

// A component the browser builds after a press, whose rows read a computed the component declares, shows each row
// with that computed's value: the server never sent it, so the rows' first read derives it.
const packagesRoot = resolve(import.meta.dirname, '../../..');

const document = `import type { Children } from '@markless/core';
import { Html } from '@markless/router';

export default function Document({ children }: { readonly children?: Children }) @{
	<Html>
		<head>
			<meta charset="utf-8" />
		</head>
		<body>{children}</body>
	</Html>
}
`;

const clockModule = `import { shared, state } from '@markless/core';

export const ticker = shared(
	() => {
		const time = state({ now: Date.UTC(2026, 0, 2) });
		return { ...time };
	},
	{ scope: 'app' },
);
`;

const timesModule = `export function minutesBetween(at: number, now: Date): string {
	return \`\${Math.round((now.getTime() - at) / 60_000)} min\`;
}

export function shortLabel(text: string, limit: { readonly chars: number }): string {
	return text.slice(0, limit.chars);
}
`;

// Shape one: the computed reads an app-wide shared() value; the row hands it to a helper that calls a method on it.
const clockPage = `import { computed, state } from '@markless/core';
import { ticker } from '../src/clock.tsrx';
import { minutesBetween } from '../src/times.ts';

type Entry = { readonly id: number; readonly at: number };

function Timeline({ entries }: { readonly entries: readonly Entry[] }) @{
	const clock = ticker();
	const now = computed(() => new Date(clock.now));

	<ol>
		@for (const entry of entries; key entry.id) {
			<li data-testid="row">{minutesBetween(entry.at, now)}</li>
		}
	</ol>
}

export default function ClockPage() @{
	let isOpen = state(false);
	const start = Date.UTC(2026, 0, 2);

	<main>
		<button type="button" data-testid="open" onClick={() => (isOpen = true)}>Open</button>
		@if (isOpen) {
			<Timeline entries={[{ id: 1, at: start - 5 * 60_000 }, { id: 2, at: start - 30 * 60_000 }]} />
		}
	</main>
}
`;

// Shape two: other names, the computed reads the component's own state and is read in an attribute and a text.
const statePage = `import { computed, state } from '@markless/core';
import { shortLabel } from '../src/times.ts';

type Card = { readonly key: string; readonly text: string };

function Deck({ cards }: { readonly cards: readonly Card[] }) @{
	let width = state(4);
	const limit = computed(() => ({ chars: width }));

	<section>
		@for (const card of cards; key card.key) {
			<p data-testid="row" title={shortLabel(card.text, limit)}>{shortLabel(card.text, limit)}</p>
		}
	</section>
}

export default function StatePage() @{
	let isShown = state(false);

	<div>
		<button type="button" data-testid="open" onClick={() => (isShown = true)}>Show</button>
		@if (isShown) {
			<Deck cards={[{ key: 'a', text: 'Plumbing' }, { key: 'b', text: 'Roofing' }]} />
		}
	</div>
}
`;

async function writeApp(): Promise<string> {
	const root = await realpath(await mkdtemp(join(tmpdir(), 'markless-browser-rows-computed-')));
	const files: Record<string, string> = {
		'package.json': '{ "type": "module" }\n',
		'vite.config.ts': `import { markless } from '@markless/core/vite';
import { router } from '@markless/router/vite';

export default { plugins: [markless(), router()] };
`,
		'document.tsrx': document,
		'src/clock.tsrx': clockModule,
		'src/times.ts': timesModule,
		'pages/clock.tsrx': clockPage,
		'pages/state.tsrx': statePage,
	};
	for (const [path, source] of Object.entries(files)) {
		await mkdir(dirname(join(root, path)), { recursive: true });
		await writeFile(join(root, path), source);
	}
	await mkdir(join(root, 'node_modules/@markless'), { recursive: true });
	for (const pkg of ['core', 'router'])
		await symlink(join(packagesRoot, pkg), join(root, 'node_modules/@markless', pkg), 'dir');
	await symlink(
		join(packagesRoot, 'router/node_modules/nitro'),
		join(root, 'node_modules/nitro'),
		'dir',
	);
	return root;
}

let buildRoot: string;
let devRoot: string;
let built: BuiltServer;
let dev: FixtureDevServer;
let browser: Browser;

beforeAll(async () => {
	[buildRoot, devRoot] = await Promise.all([writeApp(), writeApp()]);
	const nodeEnv = process.env.NODE_ENV;
	process.env.NODE_ENV = 'production';
	try {
		await buildFixture({ root: buildRoot, configFile: join(buildRoot, 'vite.config.ts') });
	} finally {
		if (nodeEnv === undefined) delete process.env.NODE_ENV;
		else process.env.NODE_ENV = nodeEnv;
	}
	built = await startBuiltServer(join(buildRoot, '.output/server/index.mjs'), {
		env: { PATH: process.env.PATH, HOST: '127.0.0.1' },
	});
	dev = await startFixtureDev(devRoot);
	browser = await launchBrowser(chromium);
}, 300_000);

afterAll(async () => {
	await built?.close();
	await dev?.close();
	await browser?.close();
	if (buildRoot) await rm(buildRoot, { recursive: true, force: true });
	if (devRoot) await rm(devRoot, { recursive: true, force: true });
}, 60_000);

async function visit(mode: 'build' | 'dev', path: string, run: (page: Page) => Promise<void>) {
	const context = await browser.newContext({
		baseURL: mode === 'build' ? built.origin : dev.origin,
	});
	try {
		const page = await context.newPage();
		const errors: string[] = [];
		page.on('pageerror', (error) =>
			errors.push(
				error.message + ' @ ' + (error.stack ?? '').split('\n').slice(1, 6).join(' | '),
			),
		);
		page.on(
			'console',
			(message) => message.text().startsWith('DIAG') && console.log(mode, message.text()),
		);
		const response = await page.goto(path);
		expect(response?.status(), mode === 'dev' ? dev.output() : '').toBe(200);
		await page.waitForLoadState('networkidle');
		await run(page);
		expect(errors).toEqual([]);
	} finally {
		await context.close();
	}
}

const rows = (page: Page) => page.getByTestId('row').allTextContents();

// A built page preloads the code a press runs; a dev page fetches about 120 modules after it, slower than the rows' time limit on a busy machine.
async function preloadPress(page: Page, path: string): Promise<void> {
	const pressed = new Set<string>();
	await visit('dev', path, async (first) => {
		first.on('request', (request) => request.resourceType() === 'script' && pressed.add(request.url()));
		await first.getByTestId('open').click();
		await first.getByTestId('row').first().waitFor({ timeout: 30_000 });
		for (let known = 0; known < pressed.size; await first.waitForTimeout(500)) known = pressed.size;
	});
	expect(pressed.size).toBeGreaterThan(0);
	await page.evaluate(
		(urls) =>
			Promise.all(
				urls.map(
					(href) =>
						new Promise<void>((loaded, failed) => {
							const link = Object.assign(document.createElement('link'), { rel: 'modulepreload', href });
							link.onload = () => (link.remove(), loaded());
							link.onerror = () => failed(new Error(`could not preload ${href}`));
							document.head.append(link);
						}),
				),
			),
		[...pressed],
	);
}

describe.each(['build', 'dev'] as const)('chromium, %s', { timeout: 60_000 }, (mode) => {
	test('rows of a component built after a press read a computed over a shared() value', async () => {
		await visit(mode, '/clock', async (page) => {
			if (mode === 'dev') await preloadPress(page, '/clock');
			await page.getByTestId('open').click();
			await expect.poll(() => rows(page)).toEqual(['5 min', '30 min']);
		});
	});

	test('rows of a component built after a press read a computed over its own state', async () => {
		await visit(mode, '/state', async (page) => {
			if (mode === 'dev') await preloadPress(page, '/state');
			await page.getByTestId('open').click();
			await expect.poll(() => rows(page)).toEqual(['Plum', 'Roof']);
			expect(await page.getByTestId('row').first().getAttribute('title')).toBe('Plum');
		});
	});
});
