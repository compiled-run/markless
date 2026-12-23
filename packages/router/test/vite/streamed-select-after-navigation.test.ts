import { mkdir, mkdtemp, realpath, rm, symlink, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'pathe';
import { chromium, type Browser, type Page } from '@playwright/test';
import { afterAll, beforeAll, expect, test } from 'vitest';
import { launchBrowser } from '../../../../scripts/test-utils/browser.ts';
import { startBuiltServer, type BuiltServer } from '../../../../scripts/test-utils/built-server.ts';
import { buildFixture } from '../support/fixture-build.ts';
import { startFixtureDev, type FixtureDevServer } from '../support/fixture-dev.ts';

// Three instances of one @markless/ui select wrapper, rendered only once their options settle after the shell
// flushes, each open and report a choice: on a loaded page and after a Link from a page holding another family.
const packagesRoot = resolve(import.meta.dirname, '../../..');
let root: string;
let browser: Browser;
let built: BuiltServer;
let dev: FixtureDevServer;

const files: Record<string, string> = {
	'package.json': '{ "type": "module" }\n',
	'vite.config.ts': `import { markless } from '@markless/core/vite';
import { router } from '@markless/router/vite';
import { ui } from '@markless/ui/vite';

export default { plugins: [ui(), markless(), router()] };
`,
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
	'components/shell.tsrx': `import { Link } from '@markless/router';
import { modal } from '@markless/ui';

export default function Shell() @{
	<nav>
		<Link href="/" data-testid="to-start">Start</Link>
		<Link href="/filters" data-testid="to-filters">Filters</Link>
		<modal.root>
			<modal.trigger>Help</modal.trigger>
			<modal.content>
				<modal.title>Help</modal.title>
			</modal.content>
		</modal.root>
	</nav>
}
`,
	'components/filter-select.tsrx': `import { computed, state } from '@markless/core';
import { select } from '@markless/ui';

export default function FilterSelect({ name, choices }: { readonly name: string; readonly choices: readonly string[] }) @{
	let value = state('');
	const shown = computed(() => (value === '' ? 'Any' : value));

	<select.root name={name} value={value} onChange={(next) => (value = next)}>
		<select.label>{name}</select.label>
		<select.trigger data-testid={name}><span data-testid={name + '-shown'}>{shown}</span></select.trigger>
		<select.field />
		<select.content>
			@for (const choice of choices; key choice) {
				<select.item value={choice} data-testid={name + '-' + choice}>
					<select.itemlabel>{choice}</select.itemlabel>
				</select.item>
			}
		</select.content>
	</select.root>
}
`,
	'pages/index.tsrx': `import Shell from '../components/shell.tsrx';

export default function Start() @{
	<main>
		<Shell />
		<h1 data-testid="start">Start</h1>
	</main>
}
`,
	'pages/filters.tsrx': `import { computed } from '@markless/core';
import FilterSelect from '../components/filter-select.tsrx';
import Shell from '../components/shell.tsrx';

export default function Filters() @{
	const sites = computed(async () => {
		await new Promise((settle) => setTimeout(settle, 400));
		return ['north', 'south'];
	});

	<main>
		<Shell />
		@try {
			<form method="get" action="/filters">
				<FilterSelect name="state" choices={['open', 'closed']} />
				<FilterSelect name="trade" choices={['plumbing', 'roofing']} />
				<FilterSelect name="site" choices={sites} />
			</form>
		} @pending {
			<p data-testid="pending">Loading the filters</p>
		}
	</main>
}
`,
};

beforeAll(async () => {
	root = await realpath(await mkdtemp(join(tmpdir(), 'markless-streamed-select-')));
	for (const [path, source] of Object.entries(files)) {
		await mkdir(dirname(join(root, path)), { recursive: true });
		await writeFile(join(root, path), source);
	}
	await mkdir(join(root, 'node_modules/@markless'), { recursive: true });
	for (const pkg of ['core', 'router'])
		await symlink(join(packagesRoot, pkg), join(root, 'node_modules/@markless', pkg), 'dir');
	await symlink(join(packagesRoot, 'headless/components'), join(root, 'node_modules/@markless/ui'), 'dir');
	await symlink(join(packagesRoot, 'router/node_modules/nitro'), join(root, 'node_modules/nitro'), 'dir');
	const nodeEnv = process.env.NODE_ENV;
	process.env.NODE_ENV = 'production';
	try {
		await buildFixture({ root, configFile: join(root, 'vite.config.ts') });
	} finally {
		if (nodeEnv === undefined) delete process.env.NODE_ENV;
		else process.env.NODE_ENV = nodeEnv;
	}
	[browser, built, dev] = await Promise.all([
		launchBrowser(chromium),
		startBuiltServer(join(root, '.output/server/index.mjs'), {
			env: { PATH: process.env.PATH, HOST: '127.0.0.1' },
		}),
		startFixtureDev(root),
	]);
	// The dev server compiles each module on its first request, which under load outlasts a press's 1 s poll.
	const warm = await browser.newContext({ baseURL: dev.origin });
	try {
		const page = await warm.newPage();
		await page.goto('/filters');
		await page.getByTestId('state').click();
		await page.locator('[data-testid="state"][aria-expanded="true"]').waitFor();
		await page.getByTestId('state-closed').click();
		await page.getByTestId('state-shown').filter({ hasText: 'closed' }).waitFor();
	} finally {
		await warm.close();
	}
}, 240_000);

afterAll(async () => {
	await Promise.all([built?.close(), dev?.close(), browser?.close()]);
	if (root) await rm(root, { recursive: true, force: true });
}, 60_000);

const servers = {
	production: () => built.origin,
	dev: () => dev.origin,
};

async function visit(origin: string, path: string, run: (page: Page) => Promise<void>) {
	const context = await browser.newContext({ baseURL: origin });
	try {
		const page = await context.newPage();
		const errors: string[] = [];
		page.on('pageerror', (error) => errors.push(error.message));
		page.on('console', (message) => {
			if (message.type() === 'error') errors.push(message.text());
		});
		await page.goto(path);
		await run(page);
		expect(errors).toEqual([]);
	} finally {
		await context.close();
	}
}

async function chooseInEach(page: Page) {
	for (const [name, choice] of [
		['state', 'closed'],
		['trade', 'roofing'],
		['site', 'south'],
	] as const) {
		const trigger = page.getByTestId(name);
		await trigger.click();
		await expect.poll(() => trigger.getAttribute('aria-expanded')).toBe('true');
		await page.getByTestId(`${name}-${choice}`).click();
		await expect.poll(() => page.getByTestId(`${name}-shown`).textContent()).toBe(choice);
	}
}

for (const [mode, origin] of Object.entries(servers)) {
	test(`${mode}: each streamed-in select opens and reports its choice on a loaded page`, async () => {
		await visit(origin(), '/filters', async (page) => {
			await page.getByTestId('site').waitFor();
			await chooseInEach(page);
		});
	}, 60_000);

	test(`${mode}: each streamed-in select opens and reports its choice after a Link from another page`, async () => {
		await visit(origin(), '/', async (page) => {
			await page.waitForLoadState('networkidle');
			await page.getByTestId('to-filters').click();
			await page.waitForURL(/\/filters$/);
			await page.getByTestId('site').waitFor();
			await chooseInEach(page);
		});
	}, 60_000);
}
