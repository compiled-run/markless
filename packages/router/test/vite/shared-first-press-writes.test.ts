import { mkdir, mkdtemp, rm, symlink, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'pathe';
import { chromium, type Browser, type Page } from '@playwright/test';
import { afterAll, beforeAll, expect, test, vi } from 'vitest';
import { startBuiltServer } from '../../../../scripts/test-utils/built-server.ts';
import { launchBrowser } from '../../../../scripts/test-utils/browser.ts';
import { buildFixture } from '../support/fixture-build.ts';

// One press that writes two shared() values keeps both writes, the first press included.

vi.setConfig({ testTimeout: 30_000 });

const packagesRoot = resolve(import.meta.dirname, '../../..');

const definitions = `export const counterState = shared(() => {
	const counter = state({ count: 0 });
	return counter;
});

export const wordsState = shared(() => {
	const words = state({ items: [] as string[] });
	return words;
});
`;

const bump = (name: string) => `export function ${name}() @{
	const counter = counterState();
	const words = wordsState();
	<button type="button" class="bump" onClick={() => { counter.count += 1; words.items.push('x'); }}>Bump</button>
}
`;

const files = {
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
	'components/st.tsrx': `import { shared, state } from '@markless/core';

${definitions}`,
	'components/parts.tsrx': `import { counterState, wordsState } from './st.tsrx';

${bump('Bump')}`,
	'pages/index.tsrx': `import { counterState, wordsState } from '../components/st.tsrx';
import { Bump } from '../components/parts.tsrx';

export default function Home() @{
	const counter = counterState();
	const words = wordsState();
	<section>
		<p class="top">Top {counter.count} {words.items.length}</p>
		<Bump />
	</section>
}
`,
	'pages/same.tsrx': `import { shared, state } from '@markless/core';

${definitions}
${bump('Bump')}
export default function Same() @{
	const counter = counterState();
	const words = wordsState();
	<section>
		<p class="top">Top {counter.count} {words.items.length}</p>
		<Bump />
	</section>
}
`,
};

let root = '';
let origin = '';
let close: (() => Promise<void>) | undefined;
let browser: Browser | undefined;

beforeAll(async () => {
	root = await mkdtemp(join(tmpdir(), 'markless-shared-first-press-'));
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

const top = (page: Page) => page.evaluate(() => document.querySelector('.top')?.textContent);

for (const [layout, path] of [
	['across files', '/'],
	['in one file', '/same'],
] as const)
	test(`${layout}: the first press keeps both shared() writes, and so does the next`, async () => {
		const page = await browser!.newPage();
		const errors: string[] = [];
		page.on('pageerror', (error) => errors.push(String(error)));
		await page.goto(origin + path);
		await page.click('.bump');
		await expect.poll(() => top(page)).toBe('Top 1 1');
		await page.click('.bump');
		await expect.poll(() => top(page)).toBe('Top 2 2');
		expect(errors).toEqual([]);
		await page.close();
	});
