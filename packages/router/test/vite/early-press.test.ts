import { existsSync } from 'node:fs';
import { mkdir, mkdtemp, rm, symlink, writeFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'pathe';
import { chromium, firefox, webkit, type Browser, type Page } from '@playwright/test';
import { afterAll, beforeAll, describe, expect, test, vi } from 'vitest';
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
		<a href="/plain" data-outside>Another site</a>
		<input type="checkbox" data-locked onClick={(event) => { if (stays) event.preventDefault(); runs += 'locked '; }} />
		<input type="checkbox" data-free onClick={(event) => { if (leaves) event.preventDefault(); runs += 'free '; }} />
		<output data-shown>{runs}</output>
		${TEXT}
		${REST}
	</main>
}`,
	'icon.tsui': `export function Icon({ onPress }: { readonly onPress: () => void }) @{
	<i data-icon onClick={onPress}>Icon</i>
}`,
	'pages/nested.tsui': `import { state } from '@markless/core';
import { Icon } from '../icon.tsui';
export default function Nested() @{
	let runs = state('');
	let yes = state(true);
	let no = state(false);
	let rows = state([{ id: 'x' }]);
	<main>
		<a href="/plain" onClick={(event) => { event.preventDefault(); runs += 'outer '; }}><b data-link onClick={() => { runs += 'inner '; }}>In a link</b></a>
		<form action="/plain" onClick={(event) => { event.preventDefault(); runs += 'outer '; }}><button data-form onClick={() => { runs += 'inner '; }}>In a form</button></form>
		<section onSubmit={(event) => { event.preventDefault(); runs += 'outer '; }}><form action="/plain" onSubmit={() => { runs += 'inner '; }}><button data-submit>Around a form</button></form></section>
		<a href="/plain" onClick={(event) => { event.preventDefault(); runs += 'outer '; }}><Icon onPress={() => { runs += 'inner '; }} /></a>
		<a href="/plain" onClick={(event) => { event.preventDefault(); runs += 'outer '; }}>@if (yes) { <b data-branch onClick={() => { runs += 'inner '; }}>In an if</b> }</a>
		<a href="/plain" onClick={(event) => { event.preventDefault(); runs += 'outer '; }}>@for (const row of rows; key row.id) { <b data-row onClick={() => { runs += 'inner '; }}>In a list</b> }</a>
		@for (const row of rows; key row.id) { <a href="/plain" onClick={(event) => { event.preventDefault(); runs += 'outer '; }}><b data-row-link onClick={() => { runs += 'inner '; }}>In a row's link</b></a> }
		<a href="/plain" onClick={(event) => { if (yes) event.preventDefault(); runs += 'outer '; }}><b data-guard onClick={() => { runs += 'inner '; }}>In a guarded link</b></a>
		<a href="/plain" onClick={(event) => { event.preventDefault(); runs += 'outer '; }}><b data-inner-guard onClick={(event) => { if (no) event.preventDefault(); runs += 'inner '; }}>A guard in a link</b></a>
		<a href="/plain" onClick={(event) => { event.preventDefault(); runs += 'outer '; }}><b data-passes onClick={(event) => { if (no) event.stopPropagation(); runs += 'inner '; }}>Might stop</b></a>
		<a href="/plain?free" onClick={(event) => { if (no) event.preventDefault(); }}><b data-free onClick={() => { runs += 'inner '; }}>In a free link</b></a>
		<a href="/plain?stopped" onClick={(event) => { event.preventDefault(); }}><b data-stopped onClick={(event) => { event.stopPropagation(); }}>Stops</b></a>
		<a href="/plain?guarded" onClick={(event) => { event.preventDefault(); }}><b data-guard-stops onClick={(event) => { if (yes) event.stopPropagation(); }}>Stops by guard</b></a>
		<button type="button" onClick={() => { rows.push({ id: 'y' }); yes = true; no = false; }}>Write each</button>
		<output data-shown>{runs}</output>
		${TEXT}
		${REST}
	</main>
}`,
	'pages/streamed.tsui': `import { computed, state } from '@markless/core';
export default function Streamed() @{
	let runs = state('');
	let yes = state(true);
	const late = computed(async () => { await new Promise((done) => setTimeout(done, 200)); return { text: 'late' }; });
	<main>
		<a href="/plain" onClick={(event) => { event.preventDefault(); runs += 'outer '; }}>@try { <b data-shell onClick={() => { runs += 'inner '; }}>{late.text}</b> } @pending { <i>wait</i> }</a>
		<a href="/plain" onClick={(event) => { if (yes) event.preventDefault(); runs += 'outer '; }}>@try { <b data-shell-guard onClick={() => { runs += 'inner '; }}>{late.text}</b> } @pending { <i>wait</i> }</a>
		@try { <section><a href="/plain" onClick={(event) => { event.preventDefault(); runs += 'outer '; }}><b data-part onClick={() => { runs += 'inner '; }}>{late.text}</b></a></section> } @pending { <i>wait</i> }
		<button type="button" onClick={() => { yes = !yes; }}>Write it</button>
		<output data-shown>{runs}</output>
		${TEXT}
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
	// Vitest's NODE_ENV=test leaves import.meta.env.DEV true in a build, and a dev page never loads itself again.
	vi.stubEnv('NODE_ENV', 'production');
	await buildFixture({ root }).finally(() => vi.unstubAllEnvs());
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
	const questions: string[] = [];
	let pageFile = '';
	let holdsPageFile = false;
	let gone = false;
	const server = createServer(async (request, response) => {
		asked.push(request.url!);
		if (request.method === 'HEAD') questions.push(request.url!);
		const answer = await fetch(app!.origin + request.url, {
			headers: { 'accept-encoding': 'identity' },
		});
		const type = answer.headers.get('content-type') ?? '';
		const body = await answer.text();
		if (type.includes('javascript')) await scripts.opened;
		// Only the script itself is held: the page's question whether the file is gone gets its answer.
		if (request.url === pageFile && holdsPageFile && request.headers['sec-fetch-dest'] === 'script') return;
		if (gone && request.url === pageFile) return response.writeHead(404).end();
		response.writeHead(answer.status, { 'content-type': type });
		pageFile ||= /"resume":\["([^"]+)"/.exec(body)?.[1] ?? '';
		const at = body.indexOf('<p data-rest');
		if (type.includes('html') && at > 0) {
			response.write(body.slice(0, at));
			await document.opened;
			return response.end(body.slice(at));
		}
		response.end(body);
	});
	await new Promise<void>((done) => server.listen(0, '127.0.0.1', done));
	return {
		origin: `http://127.0.0.1:${(server.address() as AddressInfo).port}`,
		asked,
		/** Files the page asked whether they are gone. */
		questions,
		sendDocument: document.open,
		sendScripts: scripts.open,
		/** Sends every script but the page's own resume file, which never arrives. */
		sendScriptsButPageFile() {
			holdsPageFile = true;
			scripts.open();
		},
		removePageFile: () => (gone = true),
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
		leaves: boolean | 'gone' = false,
	) {
		const server = await holdingServer();
		const page = await browser!.newPage();
		const errors: string[] = [];
		// Firefox and WebKit fail the files still loading when the visitor leaves the page, WebKit also the question whether one is gone ("due to access control checks").
		page.on('pageerror', (error) => {
			if (leaves === 'gone' && /imported module|script failed/.test(error.message)) return;
			if (!leaves || !/^error loading dynamically|script failed|due to access control checks/.test(error.message)) errors.push(error.message);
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

	const ends = [
		['while the document still loads', false],
		['after the document, before any script', true],
	] as const;
	const nested = [
		'link',
		'form',
		'submit',
		'icon',
		'branch',
		'row',
		'row-link',
		'guard',
		'inner-guard',
		'passes',
	];
	describe.each(ends)('a press inside an element that handles it too, %s', (_when, whole) => {
		test.each(nested)('%s: the outer handler keeps it from the browser', async (name) => {
			await open('/nested', async (page, server) => {
				if (whole) {
					server.sendDocument();
					await page.waitForLoadState('domcontentloaded');
				}
				await press(page, `[data-${name}]`);
				server.sendDocument();
				server.sendScripts();
				await shown(page).toBe('inner outer ');
				expect(server.asked.filter((url) => url.startsWith('/plain'))).toEqual([]);
			});
		});

		test.each([
			['free', 'an outer guard that does not cancel'],
			['stopped', 'an inner handler that stops the event'],
			['guard-stops', 'an inner guard that stops the event'],
		])('%s: %s leaves it to the browser', async (name) => {
			await open('/nested', async (page, server) => {
				if (whole) {
					server.sendDocument();
					await page.waitForLoadState('domcontentloaded');
				}
				await press(page, `[data-${name}]`);
				server.sendDocument();
				server.sendScripts();
				await page.waitForURL('**/plain?*', { waitUntil: 'commit' });
				await page.getByRole('heading', { name: 'Plain' }).waitFor();
				expect(server.asked.filter((url) => url.startsWith('/plain'))).toHaveLength(1);
			}, true);
		});
	});

	test.each(['shell', 'shell-guard', 'part'])(
		'a press in a streamed part, before any script (%s): the outer handler keeps it from the browser',
		async (name) => {
			await open('/streamed', async (page, server) => {
				await page.locator(`[data-${name}]`).waitFor();
				await page.waitForLoadState('domcontentloaded');
				await press(page, `[data-${name}]`);
				server.sendScripts();
				await shown(page).toBe('inner outer ');
				expect(server.asked.filter((url) => url.startsWith('/plain'))).toEqual([]);
			});
		},
	);

	// The page is running and a press waits for its file when the visitor leaves: the browser drops that file, and that must not load the page again.
	test.each([
		['a form its guard lets go', '[data-go]', '**/plain?word=hat&by=go', 'is still there'],
		['a link to another site', '[data-outside]', 'http://localhost:*/plain', 'is still there'],
		['a link to another site', '[data-outside]', 'http://localhost:*/plain', 'is gone'],
	])('%s pressed while the page file still loads leaves the page (%s to %s, the file %s)', async (_way, selector, target, file) => {
		await open('/guarded', async (page, server) => {
			if (file === 'is gone') server.removePageFile();
			server.sendDocument();
			server.sendScriptsButPageFile();
			await page.waitForLoadState('domcontentloaded');
			const outside = server.origin.replace('127.0.0.1', 'localhost') + '/plain';
			await page.locator('[data-outside]').evaluate((link, url) => link.setAttribute('href', url), outside);
			await press(page, '[data-free]');
			// The page file was asked for before the press, so nothing outside the browser shows that the press now waits for it.
			await page.waitForTimeout(200);
			await press(page, selector);
			await page.waitForURL(target, { waitUntil: 'commit' });
			expect(server.asked.filter((url) => url === '/guarded')).toHaveLength(1);
		}, true);
	});

	test('a press whose page file a deploy removed loads the page again once', async () => {
		await open('/guarded', async (page, server) => {
			server.removePageFile();
			server.sendDocument();
			server.sendScripts();
			await press(page, '[data-free]');
			const loads = () => server.asked.filter((url) => url === '/guarded').length;
			await expect.poll(loads).toBe(2);
			await page.waitForLoadState('load');
			const failed = page.waitForEvent('pageerror');
			await press(page, '[data-free]');
			await failed;
			expect(loads()).toBe(2);
		}, 'gone');
	});

	test.each([
		['a link its guard lets go', '/nested', '[data-free]', '**/plain?free'],
		['a form its guard lets go', '/guarded', '[data-go]', '**/plain?word=hat&by=go'],
	])('%s before any script goes where it leads when a deploy removed the page file', async (_way, path, selector, target) => {
		await open(path, async (page, server) => {
			server.removePageFile();
			await press(page, selector);
			server.sendDocument();
			server.sendScripts();
			await page.waitForURL(target, { waitUntil: 'commit' });
			await page.getByRole('heading', { name: 'Plain' }).waitFor();
			expect(server.asked.filter((url) => url === path)).toHaveLength(1);
			expect(server.questions).toEqual([]);
		}, 'gone');
	});

	// What a page asks after a press fails: WebKit's failure names no file, so the browser's own record has to have it.
	test('the browser has a script that answered 404 in its record when the import fails', async () => {
		const answers: Record<string, string> = {
			'/': '<link rel="modulepreload" crossorigin href="/preloaded.js"><p>page</p>',
			'/outer.js': 'import "./inner.js";',
			'/there-1.js': '',
			'/there-2.js': '',
		};
		const server = createServer((request, response) => {
			const body = answers[request.url!];
			const type = request.url === '/' ? 'text/html' : 'text/javascript';
			response.writeHead(body === undefined ? 404 : 200, { 'content-type': type }).end(body);
		});
		await new Promise<void>((done) => server.listen(0, '127.0.0.1', done));
		const page = await browser!.newPage();
		try {
			await page.goto(`http://127.0.0.1:${(server.address() as AddressInfo).port}/`);
			const recorded = await page.evaluate(async () => {
				// Vitest rewrites an import() written here, and the page has no such helper.
				const load = new Function('file', 'return import(file)') as (file: string) => Promise<unknown>;
				const entries = () => performance.getEntriesByType('resource') as PerformanceResourceTiming[];
				const statuses = async (file: string, missing = file) => {
					await load(file).catch(() => {});
					const found = entries().filter((entry) => entry.name.endsWith(missing));
					return found.length ? (found.at(-1)!.responseStatus ?? 'not told') : 'no entry';
				};
				const alone = await statuses('/alone.js');
				const inner = await statuses('/outer.js', '/inner.js');
				const preloaded = await statuses('/preloaded.js');
				// A full record takes no more until the page raises its limit.
				performance.setResourceTimingBufferSize(entries().length + 1);
				await load('/there-1.js');
				await load('/there-2.js');
				performance.setResourceTimingBufferSize(10_000);
				return { alone, inner, preloaded, afterFull: await statuses('/after-full.js') };
			});
			const kept = expect.toBeOneOf([404, 'not told']);
			expect(recorded).toEqual({ alone: kept, inner: kept, preloaded: kept, afterFull: kept });
		} finally {
			await page.close();
			server.closeAllConnections();
			await new Promise((done) => server.close(done));
		}
	});
});
