import { mkdir, mkdtemp, readdir, readFile, rm, symlink, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { chromium, type Browser, type Page } from '@playwright/test';
import { join, resolve } from 'pathe';
import { afterAll, beforeAll, expect, test } from 'vitest';
import { launchBrowser } from '../../../scripts/test-utils/browser.ts';
import { buildFixture } from '../../router/test/support/fixture-build.ts';
import { serveStaticDirectory, type ServedApp } from './helpers/executed-at-load.ts';

// An app without a server draws its page in the browser. A handler in a block of that page cancels a press that comes
// the moment the block shows, before the runtime has wired the block.

const form = `<form method="post" action="/sent" onSubmit={skip}><button type="submit" data-press>Skip</button></form>`;

const page = (block: string) => `import { state } from '@markless/core';

export default function App() @{
	let open = state(false);
	let last = state('');
	const stops = state([{ id: 'a' }]);
	const total = stops.length * 2;

	async function skip(event: SubmitEvent) {
		event.preventDefault();
		last = 'skipped';
	}

	<main>
		<button type="button" data-open onClick={() => (open = true)}>Open</button>
		<output data-last>{last}</output>
		@if (open) { <section>${block}</section> }
	</main>
}
`;

const blocks: Readonly<Record<string, string>> = {
	'an @if': form,
	'an @if in an @if': `@if (total > 0) { ${form} }`,
	'a @try in an @if': `@try { ${form} } @catch (error) { <p>{String(error)}</p> }`,
	'a list in an @if': `@for (const stop of stops; key stop.id) { ${form} }`,
};

// The free link has the place in its row that the held one has in the @if.
const rows = `import { state } from '@markless/core';

export default function App() @{
	let stops = state([{ id: 'a', open: false }, { id: 'b', open: true }, { id: 'c', open: true }]);
	let last = state('');

	function stay(event: MouseEvent) {
		event.preventDefault();
		last = 'stayed';
	}

	<main>
		<output data-last>{last}</output>
		<ul>
			@for (const stop of stops; key stop.id) {
				<li>
					<a href={'#free-' + stop.id} data-link={'free-' + stop.id}>Free</a>
					@if (stop.open) { <a href={'#held-' + stop.id} data-link={'held-' + stop.id} onClick={stay}>Held</a> }
				</li>
			}
		</ul>
	</main>
}
`;

const plain = page('<b>shown</b>').replace('event.preventDefault();', '');

const roots: string[] = [];
let browser: Browser | undefined;
let app: ServedApp | undefined;
let quiet = '';

async function buildApp(pages: readonly string[]): Promise<string> {
	const root = await mkdtemp(join(tmpdir(), 'markless-browser-only-'));
	roots.push(root);
	await mkdir(join(root, 'node_modules/@markless'), { recursive: true });
	await symlink(resolve(import.meta.dirname, '../../core'), join(root, 'node_modules/@markless/core'), 'dir');
	await writeFile(join(root, 'package.json'), '{ "type": "module" }\n');
	for (const [at, source] of pages.entries()) {
		await writeFile(join(root, `app${at}.tsui`), source);
		await writeFile(
			join(root, `app${at}.ts`),
			`import { render } from '@markless/core';\nimport App from './app${at}.tsui';\nawait render(App, { target: document.querySelector('#app')! });\n`,
		);
		await writeFile(
			join(root, `app${at}.html`),
			`<!doctype html><html><body><div id="app"></div><script type="module" src="/app${at}.ts"></script></body></html>`,
		);
	}
	await buildFixture({
		root,
		build: { target: 'esnext', rolldownOptions: { input: pages.map((_, at) => join(root, `app${at}.html`)) } },
		configFile: await noRouter(root),
	});
	return join(root, 'dist');
}

async function noRouter(root: string): Promise<string> {
	const file = join(root, 'vite.config.ts');
	await writeFile(file, `import { markless } from '@markless/core/vite';\n\nexport default { plugins: [markless()] };\n`);
	return file;
}

const shipped = async (dist: string) => {
	const files = (await readdir(dist, { recursive: true })).filter((file) => file.endsWith('.js'));
	return (await Promise.all(files.map((file) => readFile(join(dist, file), 'utf8')))).join('\n');
};

beforeAll(async () => {
	app = await serveStaticDirectory(await buildApp([...Object.values(blocks).map(page), rows]));
	quiet = await shipped(await buildApp([plain]));
	browser = await launchBrowser(chromium);
}, 240_000);

afterAll(async () => {
	await browser?.close();
	await app?.close();
	for (const root of roots) await rm(root, { recursive: true, force: true });
});

async function visit(at: number, use: (tab: Page) => Promise<void>) {
	const tab = await browser!.newPage();
	try {
		await tab.goto(new URL(`app${at}.html`, app!.url).href);
		await use(tab);
	} finally {
		await tab.close();
	}
}

test.each(Object.keys(blocks).map((where, at) => [where, at] as const))(
	'a form in %s, pressed the moment it shows, is cancelled by its handler and not sent',
	async (_where, at) => {
		await visit(at, async (tab) => {
			const sent: string[] = [];
			tab.on('request', (request) => {
				if (request.method() === 'POST') sent.push(new URL(request.url()).pathname);
			});
			await tab.evaluate(() => {
				new MutationObserver((_, observer) => {
					const button = document.querySelector<HTMLButtonElement>('[data-press]');
					if (!button) return;
					observer.disconnect();
					button.click();
				}).observe(document.body, { childList: true, subtree: true });
			});
			await tab.click('[data-open]');
			await expect.poll(() => tab.textContent('[data-last]')).toBe('skipped');
			expect(sent).toEqual([]);
		});
	},
);

test('a link in the @if a row was drawn with, pressed before the runtime has started, is cancelled by its handler', async () => {
	await visit(Object.keys(blocks).length, async (tab) => {
		// Pressed by code: a mouse crosses the link first, which starts the runtime.
		await tab.locator('[data-link="held-c"]').evaluate((link: HTMLAnchorElement) => link.click());
		await expect.poll(() => tab.textContent('[data-last]')).toBe('stayed');
		expect(new URL(tab.url()).hash).toBe('');
	});
});

test('a link beside the @if of a row is followed', async () => {
	await visit(Object.keys(blocks).length, async (tab) => {
		await tab.click('[data-link="free-b"]');
		expect(new URL(tab.url()).hash).toBe('#free-b');
	});
});

test('an app with no handler that cancels from a block ships none of this', () => {
	expect(quiet).toContain('shown');
	expect(quiet).not.toContain('__marklessDrawn');
});
