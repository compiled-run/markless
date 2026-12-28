import { existsSync } from 'node:fs';
import { mkdir, mkdtemp, rm, symlink, writeFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'pathe';
import { chromium, firefox, webkit, type Browser, type Page } from '@playwright/test';
import { afterAll, beforeAll, describe, expect, test } from 'vitest';
import { startBuiltServer, type BuiltServer } from '../../../../scripts/test-utils/built-server.ts';
import { launchBrowser } from '../../../../scripts/test-utils/browser.ts';
import { buildFixture } from '../support/fixture-build.ts';

// A press waits for the page from the first byte that shows the control: the test holds the rest of the document and every script itself.

const packagesRoot = resolve(import.meta.dirname, '../../..');
const REST = '<p data-rest>The rest of the page.</p>';
// WebKit draws nothing of a page still arriving until it has some 200 letters of text, and nobody can press what is not drawn.
const TEXT = `<p>${'Enough text to draw. '.repeat(15)}</p>`;

const files: Record<string, string> = {
	'document.tsui': `import type { Children } from '@markless/core';
import { Html } from '@markless/router';
export default function Document({ children }: { readonly children?: Children }) @{
	<Html><head><meta charset="utf-8" /></head><body>{children}</body></Html>
}`,
	'pages/index.tsui': `import { state } from '@markless/core';
export default function Home() @{
	let sent = state('');
	let presses = state(0);
	let picked = state('');
	let followed = state(0);
	<main>
		<form data-form onSubmit={(event) => {
			event.preventDefault();
			const data = new FormData(event.currentTarget as HTMLFormElement);
			sent = [data.get('email'), data.get('phone')].join(' ');
		}}>
			<input name="email" value="ada@mail.example" />
			<input name="phone" value="0123" />
			<button data-send>Send</button>
		</form>
		<button type="button" data-press onClick={() => presses++}>Press</button>
		<a href="/plain" data-link onClick={(event) => { event.preventDefault(); followed++; }}><b>Open</b></a>
		<select data-pick onChange={(event) => (picked = (event.target as HTMLSelectElement).value)}>
			<option value="one">One</option>
			<option value="two">Two</option>
		</select>
		<output data-shown>{sent}|{presses}|{picked}|{followed}</output>
		${TEXT}
		${REST}
	</main>
}`,
	'pages/guarded.tsui': `import { state } from '@markless/core';
export default function Guarded() @{
	let stays = state(true);
	let leaves = state(false);
	let runs = state('');
	<main>
		<form data-stays action="/plain" onSubmit={(event) => { if (stays) event.preventDefault(); runs += 'submit '; }}>
			<input name="email" value="ada@mail.example" />
			<button data-send>Send</button>
		</form>
		<form data-leaves action="/plain" onSubmit={(event) => { if (leaves) event.preventDefault(); runs += 'leaving '; }}>
			<input name="word" value="hat" />
			<button data-go name="by" value="go">Go</button>
		</form>
		<input type="checkbox" data-locked onClick={(event) => { if (stays) event.preventDefault(); runs += 'locked '; }} />
		<input type="checkbox" data-free onClick={(event) => { if (leaves) event.preventDefault(); runs += 'free '; }} />
		<output data-shown>{runs}</output>
		${TEXT}
		${REST}
	</main>
}`,
	'pages/plain.tsui': `export default function Plain() @{
	<main><h1>Plain</h1></main>
}`,
};

let root = '';
let app: BuiltServer | undefined;

beforeAll(async () => {
	root = await mkdtemp(join(tmpdir(), 'markless-early-press-'));
	await mkdir(join(root, 'node_modules/@markless'), { recursive: true });
	for (const name of ['core', 'router'])
		await symlink(join(packagesRoot, name), join(root, 'node_modules/@markless', name), 'dir');
	await symlink(
		resolve(packagesRoot, 'router/node_modules/nitro'),
		join(root, 'node_modules/nitro'),
		'dir',
	);
	for (const [file, source] of Object.entries(files)) {
		await mkdir(dirname(join(root, file)), { recursive: true });
		await writeFile(join(root, file), source);
	}
	await buildFixture({ root });
	app = await startBuiltServer(join(root, '.output/server/index.mjs'), {
		env: { PATH: process.env.PATH, HOST: '127.0.0.1' },
	});
}, 240_000);

afterAll(async () => {
	await app?.close();
	if (root) await rm(root, { recursive: true, force: true });
});

/** Serves the built app, but sends what follows `REST` and any script only when told to. */
async function holdingServer() {
	const gate = () => {
		let open = () => {};
		const opened = new Promise<void>((done) => (open = done));
		return { opened, open };
	};
	const document = gate();
	const scripts = gate();
	const asked: string[] = [];
	const server = createServer(async (request, response) => {
		asked.push(request.url!);
		const answer = await fetch(app!.origin + request.url, {
			headers: { 'accept-encoding': 'identity' },
		});
		const type = answer.headers.get('content-type') ?? '';
		const body = await answer.text();
		response.writeHead(answer.status, { 'content-type': type });
		const at = body.indexOf('<p data-rest');
		if (type.includes('html') && at > 0) {
			response.write(body.slice(0, at));
			await document.opened;
			return response.end(body.slice(at));
		}
		if (type.includes('javascript')) await scripts.opened;
		response.end(body);
	});
	await new Promise<void>((done) => server.listen(0, '127.0.0.1', done));
	return {
		origin: `http://127.0.0.1:${(server.address() as AddressInfo).port}`,
		asked,
		sendDocument: document.open,
		sendScripts: scripts.open,
		async close() {
			document.open();
			scripts.open();
			server.closeAllConnections();
			await new Promise<void>((done) => server.close(() => done()));
		},
	};
}

test('a page without handlers carries no capture', async () => {
	const html = await (await fetch(app!.origin + '/plain')).text();
	expect(html).toContain('<h1>Plain</h1>');
	expect(html).not.toContain('__marklessEarly');
});

describe.each([
	['chromium', chromium],
	...(existsSync(firefox.executablePath()) ? [['firefox', firefox] as const] : []),
	['webkit', webkit],
] as const)('%s', (_name, type) => {
	let browser: Browser | undefined;
	beforeAll(async () => {
		browser = await launchBrowser(type);
	}, 60_000);
	afterAll(async () => {
		await browser?.close();
	});

	async function open(
		path: string,
		run: (page: Page, server: Awaited<ReturnType<typeof holdingServer>>) => Promise<void>,
		leaves = false,
	) {
		const server = await holdingServer();
		const page = await browser!.newPage();
		const errors: string[] = [];
		// Firefox fails the files still loading when the visitor leaves the page.
		page.on('pageerror', (error) => {
			if (!leaves || !error.message.startsWith('error loading dynamically')) errors.push(error.message);
		});
		try {
			await page.goto(server.origin + path, { waitUntil: 'commit' });
			await page.locator('[data-shown]').waitFor({ state: 'attached' });
			await run(page, server);
			expect(errors).toEqual([]);
		} finally {
			await page.close();
			await server.close();
		}
	}
	const press = (page: Page, selector: string) =>
		page.locator(selector).click({ noWaitAfter: true });
	const shown = (page: Page) => expect.poll(() => page.locator('[data-shown]').textContent());

	const presses = [
		['submit', (page: Page) => press(page, '[data-send]'), 'ada@mail.example 0123|0||0'],
		[
			'submit with Enter',
			(page: Page) => page.locator('[name=email]').press('Enter', { noWaitAfter: true }),
			'ada@mail.example 0123|0||0',
		],
		['click', (page: Page) => press(page, '[data-press]'), '|1||0'],
		[
			'click on a link its handler keeps',
			(page: Page) => press(page, '[data-link] b'),
			'|0||1',
		],
		[
			'change',
			(page: Page) => page.locator('[data-pick]').selectOption('two', { noWaitAfter: true }),
			'|0|two|0',
		],
	] as const;

	test.each(presses)(
		'%s while the document still loads waits, then runs the handler',
		async (_press, act, result) => {
			await open('/', async (page, server) => {
				expect(await page.evaluate(() => document.readyState)).toBe('loading');
				await act(page);
				server.sendDocument();
				await page.waitForLoadState('domcontentloaded');
				expect(await page.locator('[data-shown]').textContent()).toBe('|0||0');
				server.sendScripts();
				await shown(page).toBe(result);
				expect(page.url()).toBe(`${server.origin}/`);
				expect(
					server.asked.filter((url) => url.startsWith('/?') || url === '/plain'),
				).toEqual([]);
			});
		},
	);

	test.each(presses)(
		'%s after the document, before any script, waits, then runs the handler',
		async (_press, act, result) => {
			await open('/', async (page, server) => {
				server.sendDocument();
				await page.waitForLoadState('domcontentloaded');
				await act(page);
				expect(await page.locator('[data-shown]').textContent()).toBe('|0||0');
				server.sendScripts();
				await shown(page).toBe(result);
				expect(page.url()).toBe(`${server.origin}/`);
				expect(
					server.asked.filter((url) => url.startsWith('/?') || url === '/plain'),
				).toEqual([]);
			});
		},
	);

	test('a guard on state decides about an early press once its value is there', async () => {
		await open('/guarded', async (page, server) => {
			await press(page, '[data-send]');
			await press(page, '[data-locked]');
			await press(page, '[data-free]');
			server.sendDocument();
			await expect.poll(() => page.locator('[data-free]').isChecked()).toBe(true);
			expect(await page.locator('[data-locked]').isChecked()).toBe(false);
			server.sendScripts();
			await shown(page).toBe('submit locked free ');
			expect(page.url()).toBe(`${server.origin}/guarded`);
			expect(server.asked.filter((url) => url.startsWith('/plain'))).toEqual([]);
		});
	});

	test('an early submit its guard lets go reaches the server once, with the button that sent it', async () => {
		await open('/guarded', async (page, server) => {
			await press(page, '[data-go]');
			server.sendDocument();
			// Held scripts would use up the browser's connections to this host.
			server.sendScripts();
			await page.waitForURL('**/plain?word=hat&by=go', { waitUntil: 'commit' });
			expect(server.asked.filter((url) => url.startsWith('/plain'))).toEqual([
				'/plain?word=hat&by=go',
			]);
		}, true);
	});
});
