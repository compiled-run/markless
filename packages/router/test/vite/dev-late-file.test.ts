import { mkdir, mkdtemp, realpath, rm, symlink, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { chromium, type Browser, type Page } from '@playwright/test';
import { dirname, join, resolve } from 'pathe';
import { afterAll, beforeAll, expect, test, vi } from 'vitest';
import { launchBrowser } from '../../../../scripts/test-utils/browser.ts';
import { startFixtureDev, type FixtureDevServer } from '../support/fixture-dev.ts';

vi.setConfig({ testTimeout: 60_000, hookTimeout: 60_000 });

const packagesRoot = resolve(import.meta.dirname, '../../..');
const page = (imports: string, title: string) =>
	`${imports}\n\nexport default function Page() @{\n\t<main>\n\t\t<h1>${title}</h1>\n\t</main>\n}\n`;
const files: Record<string, string> = {
	'pages/script.tsui': page("import { hi } from '../lib/hi.ts';", '{hi}'),
	'pages/no-ending.tsui': page("import { bye } from '../lib/bye';", '{bye}'),
	'pages/deep.tsui': page("import { one } from '../lib/one.ts';", '{one}'),
	'lib/one.ts': "import { two } from './two.ts';\nexport const one = `${two}`;\n",
	'lib/two.ts': "import { three } from './three.ts';\nexport const two = `${three}`;\n",
	'pages/alias.tsui': page("import { far } from '@/lib/far.ts';", '{far}'),
	'pages/bare-alias.tsui': page("import { near } from '@/lib/near';", '{near}'),
	'pages/part.tsui': page("import Part from '../components/Part.tsui';", '<Part />'),
	'components/Part.tsui': 'export default function Part() @{\n\t<b>Part</b>\n}\n',
	'pages/leaving.tsui': page('', 'Leaving'),
	'pages/nested.tsui': page("import Outer from '../lib/Outer.tsui';", '<Outer />'),
	'lib/Outer.tsui':
		"import { inner } from './inner.ts';\n\nexport default function Outer() @{\n\t<b>{inner}</b>\n}\n",
	'pages/component.tsui': page("import Late from '../lib/Late.tsui';", '<Late />'),
	'pages/words.mdx': "import Words from '../lib/Words.tsui';\n\n<Words />\n",
	'pages/style.tsui': page("import './style.css';", 'Styled'),
};
let root = '';
let dev: FixtureDevServer;
let browser: Browser;

const write = async (file: string, source: string) => {
	await mkdir(dirname(join(root, file)), { recursive: true });
	await writeFile(join(root, file), source);
};

// Resolves once the document the tab loads next hears what the dev server sends.
const listening = (tab: Page) =>
	tab
		.waitForEvent('websocket')
		.then((socket) =>
			socket.waitForEvent('framereceived', ({ payload }) =>
				String(payload).includes('"connected"'),
			),
		);

beforeAll(async () => {
	root = await realpath(await mkdtemp(join(tmpdir(), 'markless-dev-late-file-')));
	for (const [file, source] of Object.entries(files)) await write(file, source);
	await mkdir(join(root, 'node_modules/@markless'), { recursive: true });
	for (const pkg of ['core', 'router'])
		await symlink(join(packagesRoot, pkg), join(root, 'node_modules/@markless', pkg), 'dir');
	await symlink(
		resolve(packagesRoot, 'router/node_modules/nitro'),
		join(root, 'node_modules/nitro'),
		'dir',
	);
	dev = await startFixtureDev(root);
	browser = await launchBrowser(chromium);
});

afterAll(async () => {
	await browser?.close();
	await dev?.close();
	await rm(root, { recursive: true, force: true });
});

test.each([
	['a script', '/script', 'lib/hi.ts', "export const hi = 'Hi';\n", 'Hi'],
	[
		'a script imported without its ending',
		'/no-ending',
		'lib/bye.ts',
		"export const bye = 'Bye';\n",
		'Bye',
	],
	[
		'a script that another script imports',
		'/deep',
		'lib/three.ts',
		"export const three = 'Three';\n",
		'Three',
	],
	[
		'a script imported through an alias',
		'/alias',
		'lib/far.ts',
		"export const far = 'Far';\n",
		'Far',
	],
	[
		'a script imported through an alias without its ending',
		'/bare-alias',
		'lib/near.ts',
		"export const near = 'Near';\n",
		'Near',
	],
	[
		'a script that a component imports',
		'/nested',
		'lib/inner.ts',
		"export const inner = 'Inner';\n",
		'Inner',
	],
	[
		'a component',
		'/component',
		'lib/Late.tsui',
		'export default function Late() @{\n\t<b>Late</b>\n}\n',
		'Late',
	],
	[
		'a component that an MDX page imports',
		'/words',
		'lib/Words.tsui',
		'export default function Words() @{\n\t<h1>Words</h1>\n}\n',
		'Words',
	],
	['a stylesheet', '/style', 'pages/style.css', 'h1 { color: rgb(1, 2, 3); }\n', 'Styled'],
])(
	'dev server: %s made after its import reaches the open page',
	async (_, path, file, source, text) => {
		const tab = await browser.newPage();
		try {
			const ready = listening(tab);
			await tab.goto(dev.origin + path);
			await ready;
			expect(await tab.locator('body').innerText()).toMatch(
				/Failed to load url|Cannot find module|leads to no file/,
			);

			await write(file, source);
			dev.added(join(root, file));
			const title = tab.locator('h1', { hasText: new RegExp(`^${text}$`) });
			await title.waitFor({ timeout: 20_000 });
			if (file.endsWith('.css'))
				await expect
					.poll(() => title.evaluate((node) => getComputedStyle(node).color))
					.toBe('rgb(1, 2, 3)');
		} finally {
			await tab.close();
		}
	},
);

test('dev server: a page made after its address was opened shows in the open tab', async () => {
	const tab = await browser.newPage();
	try {
		const ready = listening(tab);
		expect((await tab.goto(`${dev.origin}/later`))?.status()).toBe(404);
		await ready;
		expect(await tab.locator('body').innerText()).toBe('Not found');

		await write('pages/later.tsui', page('', 'Later'));
		dev.added(join(root, 'pages/later.tsui'));
		await tab.locator('main h1', { hasText: /^Later$/ }).waitFor({ timeout: 20_000 });
	} finally {
		await tab.close();
	}
});

test.each([
	['a component', '/part', 'components/Part.tsui', 'Part', 'leads to no file'],
	['the open page', '/leaving', 'pages/leaving.tsui', 'Leaving', 'Not found'],
])(
	'dev server: %s deleted and made again, twice, returns to the open tab',
	async (_, path, file, text, gone) => {
		const tab = await browser.newPage();
		const shown = tab.locator('main h1', { hasText: new RegExp(`^${text}$`) });
		try {
			let ready = listening(tab);
			await tab.goto(dev.origin + path);
			await ready;
			for (const time of ['first', 'second']) {
				await shown.waitFor({ timeout: 20_000 });
				ready = listening(tab);
				await rm(join(root, file));
				await dev.removed(join(root, file));
				await tab.getByText(gone).first().waitFor({ timeout: 20_000 });
				await ready;

				ready = listening(tab);
				await write(file, files[file]!);
				dev.added(join(root, file));
				await shown.waitFor({ timeout: 20_000 }).catch((error) => {
					throw new Error(`the ${time} return of ${file} did not reach the tab`, {
						cause: error,
					});
				});
				await ready;
			}
		} finally {
			await tab.close();
		}
	},
);
