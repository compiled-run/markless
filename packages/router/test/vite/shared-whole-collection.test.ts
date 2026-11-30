import { mkdir, mkdtemp, rm, symlink, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'pathe';
import { chromium, type Browser, type Page } from '@playwright/test';
import { afterAll, beforeAll, expect, test, vi } from 'vitest';
import { startBuiltServer } from '../../../../scripts/test-utils/built-server.ts';
import { launchBrowser } from '../../../../scripts/test-utils/browser.ts';
import { buildFixture } from '../support/fixture-build.ts';

// A shared() value that is a whole list or a whole Set, written from another file.

vi.setConfig({ testTimeout: 30_000 });

const packagesRoot = resolve(import.meta.dirname, '../../..');

const kinds = {
	list: { initial: '<string[]>([])', write: "trophies.push('Cool dog')", count: 'trophies.length' },
	set: { initial: '(new Set<string>())', write: "trophies.add('Cool dog')", count: 'trophies.size' },
};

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
};
for (const [kind, { initial, write, count }] of Object.entries(kinds)) {
	files[`components/${kind}/t.tsrx`] = `import { shared, state } from '@markless/core';

export const trophiesState = shared(() => {
	const trophies = state${initial};
	return trophies;
});
`;
	files[`components/${kind}/award.tsrx`] = `import { trophiesState } from './t.tsrx';

export function Award() @{
	const trophies = trophiesState();
	<button type="button" data-award onClick={() => ${write}}>Award</button>
}
`;
	files[`pages/${kind}.tsrx`] = `import { computed } from '@markless/core';
import { trophiesState } from '../components/${kind}/t.tsrx';
import { Award } from '../components/${kind}/award.tsrx';

export default function Page() @{
	const trophies = trophiesState();
	const next = computed(() => ${count} + 1);
	<section>
		<p data-count>Count {${count}}</p>
		<p data-next>Next {next}</p>
		<Award />
	</section>
}
`;
}

let root = '';
let origin = '';
let close: (() => Promise<void>) | undefined;
let browser: Browser | undefined;

beforeAll(async () => {
	root = await mkdtemp(join(tmpdir(), 'markless-shared-whole-collection-'));
	for (const [file, source] of Object.entries(files)) {
		await mkdir(dirname(join(root, file)), { recursive: true });
		await writeFile(join(root, file), source);
	}
	await mkdir(join(root, 'node_modules/@markless'), { recursive: true });
	for (const pkg of ['core', 'router'])
		await symlink(join(packagesRoot, pkg), join(root, 'node_modules/@markless', pkg), 'dir');
	await symlink(resolve(packagesRoot, 'router/node_modules/nitro'), join(root, 'node_modules/nitro'), 'dir');
	const nodeEnv = process.env.NODE_ENV;
	process.env.NODE_ENV = 'production';
	try {
		await buildFixture({ root });
	} finally {
		if (nodeEnv === undefined) delete process.env.NODE_ENV;
		else process.env.NODE_ENV = nodeEnv;
	}
	const server = await startBuiltServer(join(root, '.output/server/index.mjs'), {
		env: { PATH: process.env.PATH, HOST: '127.0.0.1' },
	});
	origin = server.origin;
	close = () => server.close();
	browser = await launchBrowser(chromium);
}, 240_000);

afterAll(async () => {
	await browser?.close();
	await close?.();
	if (root) await rm(root, { recursive: true, force: true });
});

const count = (page: Page) => page.evaluate(() => document.querySelector('[data-count]')?.textContent);

for (const kind of Object.keys(kinds))
	test(`a whole ${kind} is written from another file and the page shows it`, async () => {
		const response = await fetch(`${origin}/${kind}`);
		const html = await response.text();
		expect(html).toMatch(/data-count[^>]*>Count 0</);
		expect(html).toMatch(/data-next[^>]*>Next 1</);
		const page = await browser!.newPage();
		const errors: string[] = [];
		page.on('pageerror', (error) => errors.push(String(error)));
		await page.goto(`${origin}/${kind}`);
		await page.click('[data-award]');
		await expect.poll(() => count(page)).toBe('Count 1');
		expect(await page.evaluate(() => document.querySelector('[data-next]')?.textContent)).toBe('Next 2');
		expect(errors).toEqual([]);
		await page.close();
	});
