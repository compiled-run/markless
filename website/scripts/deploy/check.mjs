// The standing pre-deploy check: every sidebar page in Chromium (muted) and WebKit (site sound off), the page chrome, three themes, every page in each site theme unlike the system's, and fixed demo presses.
// Usage: node website/scripts/deploy/check.mjs --origin <url> [--out <dir>]
import { spawn, spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { createServer } from 'node:net';
import { dirname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const FORBIDDEN = [
	{ text: 'Your pick' },
	{ text: 'not built yet', anyCase: true },
	{ text: 'Waiting for your pick' },
	{ text: 'Still being built' },
	{ text: 'Picked:' },
];
// Text a page shows on purpose: the UI grid list and table demos print the row a reader picked.
const ALLOWED = [
	{ path: '/ui/gridlist', text: 'Picked:' },
	{ path: '/ui/table', text: 'Picked:' },
];
const SHOTS = ['/', '/concepts/state'];
const UNLIKE = [
	{ site: 'dark', system: 'light' },
	{ site: 'light', system: 'dark' },
];
const UNLIKE_TABS = 6;
const PRESSES = [
	{
		page: '/router/pages',
		does: 'press a district on the wall; the card shows its address',
		async run(page) {
			const address = page.locator('.district-wall .card .address');
			const before = await address.innerText();
			await page.locator('.district-wall button.place .dot').nth(1).click();
			await page.waitForFunction(
				(was) =>
					document.querySelector('.district-wall .card .address')?.textContent !== was,
				before,
				{ timeout: 8000 },
			);
		},
	},
	{
		page: '/build/shared',
		does: 'press the blade, then the crystal texture; the blade wears crystal',
		async run(page) {
			await page.locator('fieldset.sword label.blade').click();
			await page.locator('.swatches label.swatch[data-texture="crystal"]').click();
			await page.waitForFunction(
				() =>
					document.querySelector('fieldset.sword label.blade')?.dataset.texture ===
					'crystal',
				null,
				{ timeout: 8000 },
			);
		},
	},
	{
		page: '/concepts/state',
		does: 'press Add to cart in the Beanshop playground; the cart shows 1',
		async run(page) {
			await page.locator('.beanshop button', { hasText: 'Add to cart' }).click();
			await page.waitForFunction(
				() => document.querySelector('.beanshop')?.textContent?.includes('In your cart: 1'),
				null,
				{ timeout: 8000 },
			);
		},
	},
	{
		page: '/concepts/state',
		does: 'edit the Beanshop playground, which compiles in the browser; the result shows the new words',
		async run(page) {
			const block = page.locator('.code-block', { has: page.locator('.beanshop') });
			await block.scrollIntoViewIfNeeded();
			await block.getByRole('textbox').first().click();
			await page.waitForTimeout(3000);
			const code = block.getByRole('textbox').first();
			await code.fill((await code.inputValue()).replace('Add to cart', 'Put in the bag'));
			await page
				.frameLocator('iframe.code-frame')
				.locator('button', { hasText: 'Put in the bag' })
				.or(block.locator('.beanshop button', { hasText: 'Put in the bag' }))
				.first()
				.waitFor({ timeout: 20_000 });
		},
	},
	{
		page: '/router/pages',
		does: 'edit the tree playground, whose shared() value only a child file knows, then saw the branch in the result; the address is cut',
		async run(page) {
			// Found by its tab: the edited result moves into a frame, where this page's locators do not reach.
			const block = page.locator('.code-block', {
				has: page.getByRole('tab', { name: 'branch.tsui', exact: true }),
			});
			await block.scrollIntoViewIfNeeded();
			const code = block.getByRole('textbox').first();
			await code.click();
			await page.waitForTimeout(3000);
			await code.fill((await code.inputValue()).replace('params.rest =', 'What is left:'));
			const result = block.frameLocator('iframe.code-frame');
			const label = result.locator('.label', { hasText: 'What is left:' });
			await label.waitFor({ timeout: 20_000 });
			// By key: the button is far wider than the branch, so its middle lies outside the frame.
			await result.locator('button.cut').nth(1).press('Enter');
			await label.locator('b', { hasText: /^'bough'$/ }).waitFor({ timeout: 8000 });
		},
	},
];

const freePort = () =>
	new Promise((done, fail) => {
		const server = createServer().listen(0, '127.0.0.1', () => {
			const { port } = server.address();
			server.close(() => done(port));
		});
		server.on('error', fail);
	});

// Stops for everything this process started (preview servers, browsers), so a signal handler can stop them before exiting.
export const running = new Set();
export const stopRunning = () => Promise.allSettled([...running].map((stop) => stop()));

const alive = (pid) => {
	try {
		process.kill(pid, 0);
		return true;
	} catch {
		return false;
	}
};

/** Stops the preview a killed earlier run left behind, if its recorded process group is still a wrangler. */
export function stopLeftoverPreview(pidFile) {
	if (!existsSync(pidFile)) return;
	const pid = Number(readFileSync(pidFile, 'utf8'));
	rmSync(pidFile, { force: true });
	if (!pid || !alive(pid)) return;
	const command = spawnSync('ps', ['-o', 'command=', '-p', String(pid)], {
		encoding: 'utf8',
	}).stdout;
	if (!command.includes('wrangler')) return;
	try {
		process.kill(-pid, 'SIGKILL');
		console.log(`stopped a local preview (pid ${pid}) left by an earlier run`);
	} catch {}
}

/** Serves a cloudflare-module build with wrangler's local runtime (the Worker and its assets as Cloudflare runs them, nothing uploaded). */
export async function servePreview(site, pidFile, { stderr = 'inherit' } = {}) {
	stopLeftoverPreview(pidFile);
	const port = await freePort();
	const origin = `http://127.0.0.1:${port}`;
	// The shell holds a pipe from this process and stops its process group when the pipe closes, so a killed run takes its preview with it.
	const child = spawn(
		'sh',
		[
			'-c',
			'npx "$@" & cat >/dev/null; kill 0',
			'sh',
			'--yes',
			'wrangler@4.156.0',
			'dev',
			'--local',
			'--config',
			join(site, '.output/server/wrangler.json'),
			'--ip',
			'127.0.0.1',
			'--port',
			String(port),
			'--show-interactive-dev-session=false',
		],
		{
			cwd: join(site, '.output'),
			detached: true,
			stdio: ['pipe', 'ignore', stderr],
			env: { ...process.env, WRANGLER_SEND_METRICS: 'false' },
		},
	);
	mkdirSync(dirname(pidFile), { recursive: true });
	writeFileSync(pidFile, String(child.pid));
	const stop = async () => {
		try {
			process.kill(-child.pid, 'SIGTERM');
		} catch {}
		const exited =
			child.exitCode !== null ||
			(await Promise.race([
				new Promise((done) => child.once('exit', () => done(true))),
				new Promise((done) => setTimeout(done, 10_000, false)),
			]));
		if (!exited)
			try {
				process.kill(-child.pid, 'SIGKILL');
			} catch {}
		rmSync(pidFile, { force: true });
		running.delete(stop);
	};
	running.add(stop);
	const deadline = Date.now() + 120_000;
	while (Date.now() < deadline) {
		if (child.exitCode !== null) throw new Error(`local preview exited ${child.exitCode}`);
		try {
			if ((await fetch(origin + '/', { signal: AbortSignal.timeout(5000) })).ok) {
				console.log(
					`local preview ${origin} (pid ${child.pid}, process group stopped by pid when done)`,
				);
				return { origin, stop };
			}
		} catch {}
		await new Promise((done) => setTimeout(done, 500));
	}
	await stop();
	throw new Error('local preview did not answer within 120 s');
}

const quiet = (failure) =>
	/ERR_ABORTED|cancelled|Load request cancelled|NS_BINDING_ABORTED/i.test(failure ?? '');

/** Visible-or-collapsed page text (not script or style), links to `/_` pages, and the chrome. */
function inspect({ forbidden, origin }) {
	const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT, {
		acceptNode: (node) =>
			node.parentElement?.closest('script, style, template, noscript')
				? NodeFilter.FILTER_REJECT
				: NodeFilter.FILTER_ACCEPT,
	});
	let text = '';
	for (let node = walker.nextNode(); node; node = walker.nextNode()) text += node.data + ' ';
	text = text.replace(/\s+/g, ' ');
	const found = [];
	for (const { text: needle, anyCase } of forbidden) {
		const at = (anyCase ? text.toLowerCase() : text).indexOf(
			anyCase ? needle.toLowerCase() : needle,
		);
		if (at >= 0)
			found.push(
				`"${needle}": …${text.slice(Math.max(0, at - 40), at + needle.length + 40).trim()}…`,
			);
	}
	const trials = [...document.querySelectorAll('a[href]')]
		.map((a) => new URL(a.getAttribute('href'), location.href))
		.filter(
			(url) =>
				url.origin === origin &&
				url.pathname.startsWith('/_') &&
				!url.pathname.startsWith('/_markless'),
		)
		.map((url) => url.pathname);
	const shown = (selector) =>
		[...document.querySelectorAll(selector)].some((el) => el.getClientRects().length > 0);
	return {
		found,
		trials: [...new Set(trials)],
		navbar: shown('header.site-navbar'),
		sidebar: shown('nav#docs-sidebar'),
		toggle: shown('[data-theme-toggle]'),
	};
}

async function visit(context, origin, path, problems) {
	const page = await context.newPage();
	const allowed = new Set(
		ALLOWED.filter((allow) => allow.path === path).map((allow) => allow.text),
	);
	const add = (kind, detail) => problems.push({ path, kind, detail });
	page.on(
		'console',
		(message) =>
			message.type() === 'error' && add('console error', message.text().slice(0, 300)),
	);
	page.on('pageerror', (error) => add('page error', String(error.message).slice(0, 300)));
	page.on(
		'response',
		(response) => response.status() >= 400 && add(`HTTP ${response.status()}`, response.url()),
	);
	page.on(
		'requestfailed',
		(request) =>
			!quiet(request.failure()?.errorText) &&
			add('request failed', `${request.url()} (${request.failure()?.errorText})`),
	);
	try {
		const response = await page.goto(origin + path, { waitUntil: 'load', timeout: 45_000 });
		if (!response?.ok()) add(`HTTP ${response?.status()}`, 'the page itself');
		const html = (await response?.text()) ?? '';
		for (const { text, anyCase } of FORBIDDEN)
			if (!anyCase && !allowed.has(text) && html.includes(text))
				add('forbidden text in the HTML payload', `"${text}"`);
		for (const trial of new Set(
			html.match(/\/_[a-z][a-z0-9]*-[a-z0-9-]+(?![a-z0-9.-])/g) ?? [],
		))
			add('trial page address in the HTML payload', trial);
		await page.evaluate(async () => {
			for (let step = 1; step <= 6; step++) {
				scrollTo(0, (document.body.scrollHeight * step) / 6);
				await new Promise((done) => setTimeout(done, 120));
			}
		});
		await page.waitForTimeout(800);
		const seen = await page.evaluate(inspect, {
			forbidden: FORBIDDEN.filter((rule) => !allowed.has(rule.text)),
			origin,
		});
		for (const found of seen.found) add('forbidden text', found);
		for (const trial of seen.trials) add('link to a trial page', trial);
		if (!seen.navbar) add('chrome', 'no navbar');
		if (!seen.toggle) add('chrome', 'no theme toggle');
		if (!seen.sidebar) add('chrome', 'no sidebar');
	} catch (error) {
		add('load', String(error.message).split('\n')[0]);
	} finally {
		await page.close();
	}
}

async function pool(items, size, work) {
	const queue = [...items];
	await Promise.all(
		Array.from({ length: size }, async () => {
			for (let item = queue.shift(); item !== undefined; item = queue.shift())
				await work(item);
		}),
	);
}

/** Every page once per site theme unlike the system's, where the page asks for its fixed-palette drawings; any missing file fails. */
async function visitUnlike(browser, origin, paths, problems) {
	await Promise.all(
		UNLIKE.map(async ({ site, system }) => {
			const context = await browser.newContext({
				viewport: { width: 1280, height: 860 },
				colorScheme: system,
			});
			await context.addInitScript((theme) => localStorage.setItem('theme', theme), site);
			const themes = `site ${site}, system ${system}`;
			await pool(paths, UNLIKE_TABS, async (path) => {
				const page = await context.newPage();
				const add = (kind, detail) =>
					problems.push({ path, kind: `${kind} (${themes})`, detail });
				page.on('response', (response) => {
					if (response.status() >= 400) add(`HTTP ${response.status()}`, response.url());
				});
				const drawing = new Set();
				page.on('request', (request) => {
					if (request.resourceType() === 'image') drawing.add(request);
				});
				page.on('requestfinished', (request) => drawing.delete(request));
				page.on('requestfailed', (request) => drawing.delete(request));
				try {
					await page.goto(origin + path, { waitUntil: 'load', timeout: 45_000 });
					// Lazy drawings load as they come near the screen.
					await page.evaluate(async () => {
						for (let y = 0; y < document.body.scrollHeight; y += innerHeight) {
							scrollTo(0, y);
							await new Promise((done) => setTimeout(done, 50));
						}
					});
					const deadline = Date.now() + 30_000;
					do await page.waitForTimeout(300);
					while (drawing.size > 0 && Date.now() < deadline);
					for (const request of drawing) add('image never loaded', request.url());
					const ink = await page.evaluate(() => document.documentElement.dataset.ink);
					if (ink !== site) add('theme', `<html data-ink> is ${ink}, not ${site}`);
				} catch (error) {
					add('load', String(error.message).split('\n')[0]);
				} finally {
					await page.close();
				}
			});
			await context.close();
		}),
	);
}

async function shoot(browser, name, origin, out, problems) {
	const files = [];
	const viewport = { width: 1280, height: 860 };
	const wanted = SHOTS.flatMap((path) =>
		['light', 'dark', 'site-dark-system-light'].map((mode) => ({ path, mode })),
	);
	await pool(wanted, 3, async ({ path, mode }) => {
		const slug = path === '/' ? 'home' : path.slice(1).replaceAll('/', '-');
		const context = await browser.newContext({
			viewport,
			colorScheme: mode === 'dark' ? 'dark' : 'light',
		});
		if (name === 'webkit')
			await context.addInitScript(() => localStorage.setItem('sound', 'off'));
		if (name === 'webkit' && mode === 'site-dark-system-light')
			await context.addInitScript(() => localStorage.setItem('theme', 'dark'));
		const page = await context.newPage();
		try {
			await page.goto(origin + path, { waitUntil: 'load', timeout: 45_000 });
			if (name !== 'webkit' && mode === 'site-dark-system-light')
				await page.locator('[data-theme-toggle="dark"]:visible').click();
			await page.waitForTimeout(900);
			if (
				mode === 'site-dark-system-light' &&
				(await page.evaluate(() => document.documentElement.dataset.ink)) !== 'dark'
			)
				problems.push({
					path,
					kind: 'theme',
					detail: `${name}: site dark under a light system did not set <html data-ink="dark">`,
				});
			const file = `${name}-${slug}-${mode}.png`;
			await page.screenshot({ path: join(out, file) });
			files.push(file);
		} catch (error) {
			problems.push({
				path,
				kind: 'screenshot',
				detail: `${name} ${mode}: ${String(error.message).split('\n')[0]}`,
			});
		} finally {
			await context.close();
		}
	});
	return files.toSorted();
}

async function press(browser, origin, problems) {
	const results = [];
	for (const demo of PRESSES) {
		const context = await browser.newContext({ viewport: { width: 1280, height: 860 } });
		const page = await context.newPage();
		page.on('pageerror', (error) =>
			problems.push({
				path: demo.page,
				kind: 'page error during press',
				detail: String(error.message).slice(0, 300),
			}),
		);
		try {
			await page.goto(origin + demo.page, { waitUntil: 'load', timeout: 45_000 });
			await demo.run(page);
			results.push({ ...demo, ok: true });
		} catch (error) {
			results.push({ ...demo, ok: false });
			problems.push({
				path: demo.page,
				kind: 'press',
				detail: `${demo.does}: ${String(error.message).split('\n')[0]}`,
			});
		} finally {
			await context.close();
		}
	}
	return results;
}

export async function runCheck({ origin, out, site }) {
	const started = performance.now();
	origin = origin.replace(/\/+$/, '');
	mkdirSync(out, { recursive: true });
	const { chromium, webkit } = createRequire(join(site, 'package.json'))('playwright-core');
	const { flatNav, flatUiNav } = await import(pathToFileURL(join(site, 'nav.ts')).href);
	const paths = [...new Set([...flatNav, ...flatUiNav].map((entry) => entry.href))];
	// The deploy script's own signal handler closes the browsers.
	const ownSignals = { handleSIGINT: false, handleSIGTERM: false, handleSIGHUP: false };
	const runs = await Promise.all(
		[
			['chromium', () => chromium.launch({ args: ['--mute-audio'], ...ownSignals })],
			['webkit', () => webkit.launch(ownSignals)],
		].map(async ([name, launch]) => {
			const browser = await launch();
			const close = () => browser.close();
			running.add(close);
			const problems = [];
			try {
				const context = await browser.newContext({
					viewport: { width: 1280, height: 860 },
					colorScheme: 'light',
				});
				// WebKit has no mute switch, so the site's own sound setting is off there and nothing is pressed.
				if (name === 'webkit')
					await context.addInitScript(() => localStorage.setItem('sound', 'off'));
				await Promise.all([
					pool(paths, 6, (path) => visit(context, origin, path, problems)),
					// The files a theme asks for are the same in both browsers, so one of them is enough.
					name === 'chromium' && visitUnlike(browser, origin, paths, problems),
				]);
				await context.close();
				const [shots, presses] = await Promise.all([
					shoot(browser, name, origin, out, problems),
					name === 'chromium' ? press(browser, origin, problems) : [],
				]);
				return { name, problems, shots, presses };
			} finally {
				running.delete(close);
				await browser.close();
			}
		}),
	);
	const seconds = (performance.now() - started) / 1000;
	const failures = runs.flatMap((run) =>
		run.problems.map((problem) => ({ ...problem, browser: run.name })),
	);
	const grouped = new Map();
	for (const failure of failures) {
		const key = `${failure.kind}: ${failure.detail}`;
		const entry = grouped.get(key) ?? {
			kind: failure.kind,
			detail: failure.detail,
			where: new Set(),
		};
		entry.where.add(`${failure.browser} ${failure.path}`);
		grouped.set(key, entry);
	}
	const lines = [
		`# markless.dev check: ${failures.length ? 'FAIL' : 'PASS'}`,
		'',
		`${origin}, ${new Date().toISOString()}, ${paths.length} pages x Chromium and WebKit, and x ${UNLIKE.length} site themes unlike the system's, ${seconds.toFixed(0)} s.`,
		'',
		`## Failures (${grouped.size} distinct, ${failures.length} in all)`,
		'',
		...(grouped.size
			? [...grouped.values()].map((entry) => {
					const where = [...entry.where];
					return `- **${entry.kind}**: ${entry.detail}  \n  on ${where.slice(0, 6).join(', ')}${where.length > 6 ? ` and ${where.length - 6} more` : ''}`;
				})
			: ['None.']),
		'',
		'## Demo presses (Chromium)',
		'',
		...runs
			.flatMap((run) => run.presses)
			.map((demo) => `- ${demo.ok ? 'ok' : 'FAILED'}: ${demo.page}, ${demo.does}`),
		'',
		'## Screenshots',
		'',
		...runs.flatMap((run) => run.shots).map((file) => `- ${join(out, file)}`),
		'',
	];
	writeFileSync(join(out, 'report.md'), lines.join('\n'));
	console.log(lines.join('\n'));
	console.log(`report: ${join(out, 'report.md')}`);
	if (failures.length) {
		const rank = (path) => (paths.includes(path) ? paths.indexOf(path) : paths.length);
		const first = failures.toSorted((a, b) => rank(a.path) - rank(b.path))[0];
		const error = new Error(
			`check found ${grouped.size} distinct failures; see ${join(out, 'report.md')}`,
		);
		error.page = first.path;
		error.line = `${first.kind} (${first.browser}): ${first.detail}`;
		throw error;
	}
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
	const argv = process.argv.slice(2);
	const origin = argv[argv.indexOf('--origin') + 1];
	if (!argv.includes('--origin') || !origin) {
		console.error('usage: check.mjs --origin <url> [--out <dir>]');
		process.exit(2);
	}
	const out = argv.includes('--out')
		? argv[argv.indexOf('--out') + 1]
		: join(process.cwd(), 'deploy-check');
	runCheck({ origin, out, site: join(dirname(fileURLToPath(import.meta.url)), '../..') }).catch(
		(error) => {
			console.error(error.message);
			process.exit(1);
		},
	);
}
