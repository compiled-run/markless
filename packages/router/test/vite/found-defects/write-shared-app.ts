import { cp, mkdir, mkdtemp, readdir, readFile, realpath, symlink, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import type { Browser, Page } from '@playwright/test';
import { dirname, join, resolve } from 'pathe';
import { expect } from 'vitest';
import { runtimePartDefines, type RuntimeParts } from '../../../../bundler/src/build/runtime-parts.ts';
import { buildFixture } from '../../support/fixture-build.ts';
import type { FoundDefects } from './shared-app.ts';

const packagesRoot = resolve(import.meta.dirname, '../../../..');

const base: Readonly<Record<string, string>> = {
	'package.json': '{ "type": "module" }\n',
	'vite.config.ts': `import { writeFileSync } from 'node:fs';
import { markless } from '@markless/core/vite';
import { router } from '@markless/router/vite';
import { ui } from '@markless/ui/vite';

// An app can build its browser code twice; the last build is the one served.
let compiled;
const recordRuntimeParts = {
	name: 'record-runtime-parts',
	applyToEnvironment: ({ config }) => config.consumer === 'client',
	configResolved({ plugins }) {
		compiled = plugins.find(({ name }) => name === 'markless:late-runtime-parts').api.compiled;
	},
	generateBundle: () => writeFileSync(import.meta.dirname + '/runtime-parts.json', JSON.stringify(compiled())),
};

export default { plugins: [ui(), markless(), router(), recordRuntimeParts] };
`,
	'document.tsui': `import type { Children } from '@markless/core';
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

// Two sets of defects that name one file would hide each other's, so writing a file twice fails.
async function writeFiles(root: string, files: Readonly<Record<string, string>>) {
	for (const [path, source] of Object.entries(files)) {
		await mkdir(dirname(join(root, path)), { recursive: true });
		await writeFile(join(root, path), source, { flag: 'wx' });
	}
}

async function linkPackages(root: string) {
	await mkdir(join(root, 'node_modules/@markless'), { recursive: true });
	for (const pkg of ['core', 'router'])
		await symlink(join(packagesRoot, pkg), join(root, 'node_modules/@markless', pkg), 'dir');
	await symlink(
		join(packagesRoot, 'headless/components'),
		join(root, 'node_modules/@markless/ui'),
		'dir',
	);
	await symlink(
		join(packagesRoot, 'router/node_modules/nitro'),
		join(root, 'node_modules/nitro'),
		'dir',
	);
}

// An app of its own from `extra`, with the document and config of the shared one.
export async function writeApp(extra: Readonly<Record<string, string>>): Promise<string> {
	const own = await realpath(await mkdtemp(join(tmpdir(), 'markless-app-found-defects-own-')));
	await writeFiles(own, { ...base, ...extra });
	await linkPackages(own);
	return own;
}

export async function buildProduction(root: string) {
	const nodeEnv = process.env.NODE_ENV;
	process.env.NODE_ENV = 'production';
	try {
		await buildFixture({ root, configFile: join(root, 'vite.config.ts') });
	} finally {
		if (nodeEnv === undefined) delete process.env.NODE_ENV;
		else process.env.NODE_ENV = nodeEnv;
	}
}

/** What the build compiled into the browser runtime, by switch: whether it kept the code each names. */
export async function runtimeSwitches(root: string): Promise<Readonly<Record<string, string>>> {
	const parts = JSON.parse(await readFile(join(root, 'runtime-parts.json'), 'utf8')) as RuntimeParts;
	return runtimePartDefines((part) => parts[part]);
}

// Each page adds about 25 MB to the client build's peak; the build of 54 pages went over CI's memory ceiling.
const PAGES_PER_APP = 40;

/** Writes one app holding every set's pages, plus `files`, and returns its root for the caller to remove. */
export async function writeSharedApp(
	prefix: string,
	sets: readonly Pick<FoundDefects, 'files' | 'fixture'>[],
	files: Readonly<Record<string, string>> = {},
): Promise<string> {
	const root = await realpath(await mkdtemp(join(tmpdir(), prefix)));
	for (const { fixture } of sets)
		if (fixture)
			await cp(resolve(import.meta.dirname, '../../fixtures', fixture), root, { recursive: true });
	for (const each of [base, files, ...sets.map((set) => set.files ?? {})]) await writeFiles(root, each);
	const pages = (await readdir(join(root, 'pages'), { recursive: true })).filter((file) => file.endsWith('.tsui'));
	if (pages.length > PAGES_PER_APP)
		throw new Error(
			`This app has ${pages.length} pages and may hold ${PAGES_PER_APP}: move a set to another found-defects app, or to a new test file with its own folder under found-defects/.`,
		);
	await linkPackages(root);
	return root;
}

/** Opens `path` in a context of its own, runs `run` once the page is idle, and fails on any page error. */
export async function visitPage(
	browser: Browser,
	origin: string,
	path: string,
	run: (page: Page) => Promise<void>,
) {
	const context = await browser.newContext({ baseURL: origin });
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
