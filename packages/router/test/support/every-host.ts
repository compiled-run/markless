import { createHash } from 'node:crypto';
import { spawn } from 'node:child_process';
import { constants } from 'node:fs';
import { cp, mkdir, readdir, rm, writeFile } from 'node:fs/promises';
import { join, resolve } from 'pathe';
import { launchBrowser } from '../../../../scripts/test-utils/browser.ts';
import { HOST_STARTS, type HostStart } from './hosts.ts';

const STAND_IN = join(import.meta.dirname, 'host-stand-in.mjs');
const WRANGLER = resolve(import.meta.dirname, '../../node_modules/.bin/wrangler');
const START_TIMEOUT_MS = 40_000;
const VISITOR = 'Ada';
const VISITOR_HASH = createHash('sha256').update(VISITOR).digest('hex');
const SLOW_PART_MS = 1_000;

export const HOSTS_WITH_APPS = Object.entries(HOST_STARTS).flatMap(([preset, start]) =>
	'by' in start ? [{ preset, start }] : [],
);

/** One host per way of running the app: a visitor also presses, sends a form and watches a page stream there. */
const VISITED_IN_BROWSER = new Set(['node', 'cloudflare-module', 'vercel', 'netlify']);

/** Adds what each host is asked for: a page whose computed calls server code with a Node module, an API route, and a page with a button, a form and a slow part. */
export async function addHostPages(app: string): Promise<void> {
	const files = {
		'server/greet.ts': [
			"import { createHash } from 'node:crypto';",
			'',
			'export async function greet(name: string) {',
			"\treturn { hash: createHash('sha256').update(name).digest('hex') };",
			'}',
		],
		'pages/hello/[name].tsui': [
			"import { computed } from '@markless/core';",
			"import type { PageProps } from '@markless/router';",
			"import { greet } from '../../server/greet.ts';",
			'',
			'export default function Hello({ params }: PageProps<{ name: string }>) @{',
			'\tconst greeting = computed(async () => greet(params.name));',
			'',
			'\t<main>',
			'\t\t@try {',
			'\t\t\t<p>{greeting.hash}</p>',
			'\t\t} @pending {',
			'\t\t\t<p>loading</p>',
			'\t\t}',
			'\t</main>',
			'}',
		],
		'pages/visit.tsui': [
			"import { computed, state } from '@markless/core';",
			'',
			'export default function Visit() @{',
			'\tlet presses = state(0);',
			'\tconst slow = computed(async () => {',
			`\t\tawait new Promise((done) => setTimeout(done, ${SLOW_PART_MS}));`,
			"\t\treturn 'arrived later';",
			'\t});',
			'',
			'\t<main>',
			'\t\t<button onClick={() => presses++}>Pressed {presses}</button>',
			'\t\t<form method="post" action="/api/visitor">',
			'\t\t\t<input name="name" />',
			'\t\t</form>',
			'\t\t@try {',
			'\t\t\t<p>{slow}</p>',
			'\t\t} @pending {',
			'\t\t\t<p>still on its way</p>',
			'\t\t}',
			'\t</main>',
			'}',
		],
		'api/visitor.post.ts': [
			"import type { EndpointHttpContext } from '@markless/router';",
			'',
			'export default async function visitor({ request }: EndpointHttpContext) {',
			'\tconst form = await request.formData();',
			"\treturn Response.redirect(new URL(`/hello/${form.get('name')}`, request.url), 303);",
			'}',
		],
		'api/host-check.ts': ["export default () => Response.json({ host: 'answers' });"],
	};
	for (const [file, lines] of Object.entries(files)) {
		await mkdir(join(app, file, '..'), { recursive: true });
		await writeFile(join(app, file), `${lines.join('\n')}\n`);
	}
}

type Build = (app: string, env: NodeJS.ProcessEnv) => Promise<{ status: number | null; output: string }>;

/** Builds the app for each host in turn, `lanes` copies of it at a time, and returns what is wrong on each host. */
export async function checkEveryHost(
	app: string,
	build: Build,
	lanes: number,
	hosts = HOSTS_WITH_APPS,
): Promise<Record<string, readonly string[]>> {
	const waiting = [...hosts];
	const problems: Record<string, readonly string[]> = {};
	await Promise.all(
		Array.from({ length: lanes }, async (_, lane) => {
			const copy = `${app}-lane-${lane}`;
			await cp(app, copy, { recursive: true, verbatimSymlinks: true, mode: constants.COPYFILE_FICLONE });
			const own = new Set(await readdir(copy));
			for (let host = waiting.shift(); host; host = waiting.shift()) {
				// Only what the last host's build wrote goes, so a host never passes on another one's files.
				for (const name of await readdir(copy))
					if (!own.has(name)) await rm(join(copy, name), { recursive: true });
				const { status, output } = await build(copy, { NITRO_PRESET: host.preset });
				problems[host.preset] =
					status === 0
						? await visit(copy, host).catch((error: unknown) => [String(error)])
						: [`build failed\n${output}`];
			}
			await rm(copy, { recursive: true, force: true });
		}),
	);
	return Object.fromEntries(Object.entries(problems).filter(([, found]) => found.length > 0));
}

function commandFor(start: HostStart): readonly string[] {
	switch (start.by) {
		case 'node':
			return [process.execPath, start.entry];
		case 'bun':
			return ['bun', start.entry];
		case 'deno':
			return ['deno', 'run', '-A', start.entry];
		case 'worker':
			return [WRANGLER, 'dev', '--config', start.config, '--port', '0', '--inspector-port', '0'];
		case 'pages-worker':
			return [WRANGLER, 'pages', 'dev', start.folder, '--port', '0', '--inspector-port', '0'];
		case 'files':
			return [process.execPath, STAND_IN, start.by, start.files];
		default:
			return [process.execPath, STAND_IN, start.by, start.files, start.entry];
	}
}

async function visit(app: string, { preset, start }: (typeof HOSTS_WITH_APPS)[number]): Promise<string[]> {
	const [command, ...args] = commandFor(start);
	const { TEST: _test, ...env } = process.env;
	const child = spawn(command!, args, {
		cwd: app,
		env: { ...env, PORT: '0', HOST: '127.0.0.1', CI: '1', WRANGLER_SEND_METRICS: 'false' },
		stdio: ['ignore', 'pipe', 'pipe'],
		detached: true,
	});
	let output = '';
	const stopped = new Promise<void>((done) => child.once('close', () => done()));
	try {
		const origin = await new Promise<string>((ready, fail) => {
			const timer = setTimeout(() => fail(new Error(`did not start\n${output}`)), START_TIMEOUT_MS);
			const read = (chunk: Buffer) => {
				output += chunk;
				const url = /(?:Listening on:?|Ready on|listening on)\s+(http:\/\/\S+?:\d+)/i.exec(output);
				if (!url) return;
				clearTimeout(timer);
				ready(new URL(url[1]!).origin);
			};
			child.stdout.on('data', read);
			child.stderr.on('data', read);
			child.once('error', fail);
			child.once('exit', (code) => fail(new Error(`stopped (${code}) before it started\n${output}`)));
		});
		const problems = await problemsAt(origin, start.by !== 'files');
		if (VISITED_IN_BROWSER.has(preset)) problems.push(...(await problemsInBrowser(origin)));
		return problems.length > 0 ? [...problems, output] : [];
	} finally {
		// A cluster and wrangler start processes of their own, so the whole group stops.
		if (child.pid && child.exitCode === null) process.kill(-child.pid, 'SIGKILL');
		await stopped;
	}
}

async function problemsAt(origin: string, runsCode: boolean): Promise<string[]> {
	const problems: string[] = [];
	const get = async (path: string) => {
		const response = await fetch(origin + path, { signal: AbortSignal.timeout(20_000) });
		return { status: response.status, text: await response.text() };
	};
	const home = await get('/');
	if (home.status !== 200 || !home.text.includes('<main')) problems.push(`/ answered ${home.status}`);
	const scripts = [...home.text.matchAll(/\/build\/[^"'\s]+?\.js/g)].map(([path]) => path);
	if (scripts.length === 0) problems.push('/ names no script file');
	for (const path of new Set(scripts)) {
		const { status } = await get(path);
		if (status !== 200) problems.push(`${path} answered ${status}`);
	}
	if (!runsCode) return problems;
	const hello = await get(`/hello/${VISITOR}`);
	if (!hello.text.includes(VISITOR_HASH))
		problems.push(`the page that calls server code answered ${hello.status}: ${hello.text.slice(0, 300)}`);
	const api = await get('/api/host-check');
	if (!api.text.includes('"host":"answers"')) problems.push(`the API route answered ${api.status}`);
	const missing = await get('/no-such-page');
	if (missing.status !== 404) problems.push(`a page that does not exist answered ${missing.status}`);
	return problems;
}

async function problemsInBrowser(origin: string): Promise<string[]> {
	const problems: string[] = [];
	const response = await fetch(`${origin}/visit`, { signal: AbortSignal.timeout(20_000) });
	const text = new TextDecoder();
	let html = '';
	let streamed = false;
	for await (const chunk of response.body ?? []) {
		html += text.decode(chunk, { stream: true });
		streamed ||= html.includes('still on its way') && !html.includes('arrived later');
	}
	if (!streamed) problems.push('/visit came in one piece: its slow part held back the rest');
	if (!html.includes('arrived later')) problems.push('/visit ended without its slow part');

	const browser = await launchBrowser();
	try {
		const page = await browser.newPage();
		page.setDefaultTimeout(10_000);
		page.on('pageerror', (error) => problems.push(`/visit threw ${error.message}`));
		const attempt = (what: string, run: () => Promise<unknown>) =>
			run().catch((error: unknown) => problems.push(`${what}: ${String(error)}`));
		await page.goto(`${origin}/visit`);
		await attempt('the slow part did not show', () => page.getByText('arrived later').waitFor());
		await attempt('a press did nothing', async () => {
			await page.getByRole('button').click();
			await page.getByText('Pressed 1').waitFor();
		});
		await attempt('the form did not lead to the page it is sent on to', async () => {
			await page.locator('input').fill(VISITOR);
			await page.locator('input').press('Enter');
			await page.waitForURL(`${origin}/hello/${VISITOR}`);
			await page.getByText(VISITOR_HASH).waitFor();
		});
	} finally {
		await browser.close();
	}
	return problems;
}
