import { mkdir, mkdtemp, rm, symlink, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'pathe';
import { chromium, type Browser, type Page } from '@playwright/test';
import { afterAll, beforeAll, expect, test } from 'vitest';
import { launchBrowser } from '../../../../scripts/test-utils/browser.ts';
import { startBuiltServer, type BuiltServer } from '../../../../scripts/test-utils/built-server.ts';
import { buildFixture } from '../support/fixture-build.ts';

// A layout's header holds a component whose @if is decided by a prop the layout never passes, with a child component
// in its arms; the components passed to the layout as children keep their attribute updates on a built page.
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
	'lib/Pick.tsrx': `import { state } from '@markless/core';

function Glyph({ cls }: { cls?: string }) @{
	<i class={cls ? 'glyph ' + cls : 'glyph'}>*</i>
}

export function Pick({ icon }: { icon?: boolean }) @{
	let n = state(0);

	<span>
		@if (icon) {
			<button onClick={() => (n = n + 1)}><Glyph cls="big" /></button>
		} @else {
			<button onClick={() => (n = n + 1)}><Glyph />Pick</button>
		}
	</span>
}
`,
	'lib/Frame.tsrx': `import type { Children } from '@markless/core';
import { Pick } from './Pick.tsrx';

export function Frame({ children }: { children?: Children }) @{
	<div>
		<header><Pick /></header>
		<section>{children}</section>
	</div>
}
`,
	'lib/Toggle.tsrx': `import { state } from '@markless/core';

export function Toggle() @{
	let open = state(false);

	<div>
		<button aria-expanded={open} onClick={() => (open = !open)}>Toggle</button>
		<p data-panel hidden={!open}>Panel</p>
	</div>
}
`,
	'pages/framed.tsrx': `import { Frame } from '../lib/Frame.tsrx';
import { Toggle } from '../lib/Toggle.tsrx';

export default function Framed() @{
	<Frame>
		<Toggle />
	</Frame>
}
`,
};

beforeAll(async () => {
	browser = await launchBrowser(chromium);
	const root = await mkdtemp(join(tmpdir(), 'markless-layout-children-'));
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

test("a component passed as a layout's children updates its attributes beside an @if decided by an absent prop", async () => {
	await visit('/framed', async (page) => {
		const toggle = page.getByRole('button', { name: 'Toggle' });
		await toggle.click();
		await expect.poll(() => page.locator('[data-panel]').isHidden()).toBe(false);
		await expect.poll(() => toggle.getAttribute('aria-expanded')).toBe('true');
		await toggle.click();
		await expect.poll(() => page.locator('[data-panel]').isHidden()).toBe(true);
		await expect.poll(() => toggle.getAttribute('aria-expanded')).toBe('false');
	});
});
