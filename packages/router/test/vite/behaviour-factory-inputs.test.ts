import { mkdir, mkdtemp, rm, symlink, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'pathe';
import { chromium, type Browser, type Page } from '@playwright/test';
import { afterAll, beforeAll, expect, test } from 'vitest';
import { launchBrowser } from '../../../../scripts/test-utils/browser.ts';
import { startBuiltServer, type BuiltServer } from '../../../../scripts/test-utils/built-server.ts';
import { buildFixture } from '../support/fixture-build.ts';

// A behaviour factory's arguments reach it after resume, whether each is state, a prop, a computed or an expression over them.
const packagesRoot = resolve(import.meta.dirname, '../../..');
const roots: string[] = [];
let browser: Browser;
let app: BuiltServer;

const files: Record<string, string> = {
	'document.tsrx': `import type { Children } from '@markless/core';
import { Html } from '@markless/router';

export default function Document({ children }: { readonly children?: Children }) @{
	<Html>
		<head>
			<meta charset="utf-8" />
		</head>
		<body>{children}</body>
	</Html>
}
`,
	'lib/behave.ts': `export const mark = (value: unknown) => (el: HTMLElement) => {
	el.dataset.got = String(value);
};
`,
	'lib/Badge.tsrx': `import { computed } from '@markless/core';
import { mark } from './behave.ts';

export function Badge({ label, size }: { label?: string | null; size: number }) @{
	const twice = computed(() => size * 2);

	<p>
		<span data-plain attach={mark(label)}>plain</span>
		<span data-fallback attach={mark(label ?? undefined)}>fallback</span>
		<span data-computed attach={mark(twice)}>computed</span>
	</p>
}
`,
	'pages/factory-prop.tsrx': `import { Badge } from '../lib/Badge.tsrx';

export default function FactoryProp() @{
	const rows = [{ id: 1, name: 'one' }, { id: 2, name: 'two' }];

	<main>
		<Badge label="north" size={3} />
		@for (const row of rows; key row.id) {
			<Badge label={row.name} size={row.id} />
		}
	</main>
}
`,
	'pages/factory-local.tsrx': `import { computed, state } from '@markless/core';
import { mark } from '../lib/behave.ts';

export default function FactoryLocal() @{
	let size = state(4);
	const twice = computed(() => size * 2);

	<main>
		<span data-state attach={mark(size)}>state</span>
		<span data-computed attach={mark(twice)}>computed</span>
		<span data-expression attach={mark(size + 1)}>expression</span>
		<span data-list attach={mark([size, twice])}>list</span>
		<button onClick={() => (size = size + 1)}>Grow</button>
	</main>
}
`,
};

beforeAll(async () => {
	browser = await launchBrowser(chromium);
	const root = await mkdtemp(join(tmpdir(), 'markless-behaviour-inputs-'));
	roots.push(root);
	const all: Record<string, string> = {
		'package.json': '{ "type": "module" }\n',
		'vite.config.ts': `import { markless } from '@markless/core/vite';
import { router } from '@markless/router/vite';

export default { plugins: [markless(), router()] };
`,
		...files,
	};
	for (const [path, source] of Object.entries(all)) {
		await mkdir(dirname(join(root, path)), { recursive: true });
		await writeFile(join(root, path), source);
	}
	await mkdir(join(root, 'node_modules/@markless'), { recursive: true });
	for (const pkg of ['core', 'router'])
		await symlink(join(packagesRoot, pkg), join(root, 'node_modules/@markless', pkg), 'dir');
	await symlink(join(packagesRoot, 'router/node_modules/nitro'), join(root, 'node_modules/nitro'), 'dir');
	const nodeEnv = process.env.NODE_ENV;
	process.env.NODE_ENV = 'production';
	try {
		await buildFixture({ root, configFile: join(root, 'vite.config.ts') });
	} finally {
		if (nodeEnv === undefined) delete process.env.NODE_ENV;
		else process.env.NODE_ENV = nodeEnv;
	}
	app = await startBuiltServer(join(root, '.output/server/index.mjs'), {
		env: { PATH: process.env.PATH, HOST: '127.0.0.1' },
	});
}, 240_000);

afterAll(async () => {
	await app?.close();
	await browser?.close();
	for (const root of roots) await rm(root, { recursive: true, force: true });
}, 60_000);

async function visit(path: string, run: (page: Page) => Promise<void>) {
	const context = await browser.newContext({ baseURL: app.origin });
	try {
		const page = await context.newPage();
		const errors: string[] = [];
		page.on('pageerror', (error) => errors.push(error.message));
		const response = await page.goto(path);
		expect(response?.status()).toBe(200);
		await page.waitForLoadState('networkidle');
		await run(page);
		expect(errors).toEqual([]);
	} finally {
		await context.close();
	}
}

const got = (page: Page, selector: string) =>
	page.locator(selector).evaluateAll((elements) => elements.map((el) => (el as HTMLElement).dataset.got));

test('a behaviour factory in the page receives state, computed and expression arguments, and follows them', async () => {
	await visit('/factory-local', async (page) => {
		await expect.poll(() => got(page, '[data-state]')).toEqual(['4']);
		await expect.poll(() => got(page, '[data-computed]')).toEqual(['8']);
		await expect.poll(() => got(page, '[data-expression]')).toEqual(['5']);
		await expect.poll(() => got(page, '[data-list]')).toEqual(['4,8']);
		await page.getByRole('button', { name: 'Grow' }).click();
		await expect.poll(() => got(page, '[data-state]')).toEqual(['5']);
		await expect.poll(() => got(page, '[data-computed]')).toEqual(['10']);
		await expect.poll(() => got(page, '[data-expression]')).toEqual(['6']);
	});
});

test('a behaviour factory in a component receives its props, an expression over them and its computeds', async () => {
	await visit('/factory-prop', async (page) => {
		await expect.poll(() => got(page, '[data-plain]')).toEqual(['north', 'one', 'two']);
		await expect.poll(() => got(page, '[data-fallback]')).toEqual(['north', 'one', 'two']);
		await expect.poll(() => got(page, '[data-computed]')).toEqual(['6', '2', '4']);
	});
});
