import { mkdir, mkdtemp, rm, symlink, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'pathe';
import { chromium, type Browser, type Page } from '@playwright/test';
import { afterAll, beforeAll, expect, test } from 'vitest';
import { launchBrowser } from '../../../../scripts/test-utils/browser.ts';
import { startBuiltServer, type BuiltServer } from '../../../../scripts/test-utils/built-server.ts';
import { buildFixture } from '../support/fixture-build.ts';

// A @markless/ui tab set that first renders in a streamed @try arm switches on a press made right after load, in a production build.
const packagesRoot = resolve(import.meta.dirname, '../../..');
let root: string;
let browser: Browser;
let app: BuiltServer;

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

const job = `import { computed } from '@markless/core';
import { tabs } from '@markless/ui';

const load = async () => {
	await new Promise((done) => setTimeout(done, 300));
	return { quotes: ['x', 'y'], history: ['p', 'q', 'r'] };
};

function Sheet({ quotes, history }: { readonly quotes: readonly string[]; readonly history: readonly string[] }) @{
	const quotesLabel = computed(() => \`Quotes (\${quotes.length})\`);
	const historyLabel = computed(() => \`History (\${history.length})\`);

	<tabs.root value="overview" selectOnFocus={false}>
		<tabs.list aria-label="About this job">
			<tabs.trigger value="overview" data-testid="overview">Overview</tabs.trigger>
			<tabs.trigger value="quotes" data-testid="quotes">{quotesLabel}</tabs.trigger>
			<tabs.trigger value="money" data-testid="money">Money</tabs.trigger>
			<tabs.trigger value="history" data-testid="history">{historyLabel}</tabs.trigger>
		</tabs.list>
		<tabs.content value="overview" data-testid="overview-panel">Overview</tabs.content>
		<tabs.content value="quotes" data-testid="quotes-panel">Quotes</tabs.content>
		<tabs.content value="money" data-testid="money-panel">Money</tabs.content>
		<tabs.content value="history" data-testid="history-panel">History</tabs.content>
	</tabs.root>
}

export default function Job() @{
	const job = computed(async () => load());

	<main>
		@try {
			<Sheet quotes={job.quotes} history={job.history} />
		} @pending {
			<p>Loading</p>
		}
	</main>
}
`;

beforeAll(async () => {
	root = await mkdtemp(join(tmpdir(), 'markless-tabs-streamed-arm-'));
	const files: Record<string, string> = {
		'package.json': '{ "type": "module" }\n',
		'vite.config.ts': `import { markless } from '@markless/core/vite';
import { router } from '@markless/router/vite';
import { ui } from '@markless/ui/vite';

export default { plugins: [ui(), markless(), router()] };
`,
		'document.tsrx': document,
		'pages/index.tsrx': job,
	};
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
	browser = await launchBrowser(chromium);
	app = await startBuiltServer(join(root, '.output/server/index.mjs'), {
		env: { PATH: process.env.PATH, HOST: '127.0.0.1' },
	});
}, 240_000);

afterAll(async () => {
	await app?.close();
	await browser?.close();
	if (root) await rm(root, { recursive: true, force: true });
}, 60_000);

async function expectShows(page: Page, tab: string) {
	await page.getByTestId(tab).click();
	await expect.poll(() => page.getByTestId(tab).getAttribute('aria-selected')).toBe('true');
	await expect.poll(() => page.getByTestId(`${tab}-panel`).getAttribute('hidden')).toBe(null);
}

test('a tab pressed right after load shows its panel, whether its label is plain or computed', async () => {
	const context = await browser.newContext({ baseURL: app.origin });
	try {
		const page = await context.newPage();
		const errors: string[] = [];
		page.on('pageerror', (error) => errors.push(error.message));
		await page.goto('/', { waitUntil: 'load' });
		expect(await page.getByTestId('quotes').textContent()).toBe('Quotes (2)');
		await expectShows(page, 'money');
		await expectShows(page, 'quotes');
		await expectShows(page, 'history');
		await expectShows(page, 'overview');
		expect(errors).toEqual([]);
	} finally {
		await context.close();
	}
});
