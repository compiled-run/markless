import { spawn, type ChildProcess } from 'node:child_process';
import { cp, mkdir, mkdtemp, rm, symlink, writeFile } from 'node:fs/promises';
import { createServer, get, type ServerResponse } from 'node:http';
import type { AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import { join, resolve } from 'pathe';
import { afterAll, beforeAll, describe, expect, test, vi } from 'vitest';
import { startBuiltServer, type BuiltServer } from '../../../../scripts/test-utils/built-server.ts';
import { buildFixture } from '../support/fixture-build.ts';

// A streamed page's handler returns before its arms render, so a collection then lost Nitro's request context there.

vi.setConfig({ testTimeout: 120_000 });

const packagesRoot = resolve(import.meta.dirname, '../../..');
const wrangler = resolve(import.meta.dirname, '../../node_modules/.bin/wrangler');
const LOADS = 200;

// Every page's late arm waits until every page has sent its head, so all the pages are rendering at once.
let holding = true;
const heldLate: ServerResponse[] = [];
const gate = createServer((request, response) => {
	const late = new URL(request.url!, 'http://gate').searchParams.get('part') === 'late';
	if (late && holding) heldLate.push(response);
	else response.end();
});
const releaseLate = () => {
	holding = false;
	for (const response of heldLate.splice(0)) response.end();
};

// The late arm streams; the nested value starts only once that arm renders.
const page = (gateUrl: string) =>
	[
		"import { computed } from '@markless/core';",
		"import type { PageProps } from '@markless/router';",
		'',
		'async function whoAsked(part: string): Promise<string> {',
		"\tif (!import.meta.env.SSR) return 'browser';",
		"\tconst { askedBy } = await import('../server/asked.ts');",
		`\treturn await askedBy(part, ${JSON.stringify(gateUrl)} + '?part=' + part);`,
		'}',
		'',
		'function Nested() @{',
		"\tconst nested = computed(async () => ({ seen: await whoAsked('nested') }));",
		'\t@try {',
		'\t\t<p>{nested.seen}</p>',
		'\t} @pending {',
		'\t\t<p>nested pending</p>',
		'\t}',
		'}',
		'',
		'export default function Whose({ http }: PageProps) @{',
		"\tconst id = http.url.searchParams.get('id') ?? '';",
		"\tconst shell = computed(async () => ({ seen: await whoAsked('shell') }));",
		"\tconst late = computed(async () => ({ seen: await whoAsked('late') }));",
		'',
		'\t<main data-id={id}>',
		'\t\t@try {',
		'\t\t\t<p>{shell.seen}</p>',
		'\t\t} @pending {',
		'\t\t\t<p>shell pending</p>',
		'\t\t}',
		'\t\t@try {',
		'\t\t\t<section>',
		'\t\t\t\t<p>{late.seen}</p>',
		'\t\t\t\t<Nested />',
		'\t\t\t</section>',
		'\t\t} @pending {',
		'\t\t\t<p>late pending</p>',
		'\t\t}',
		'\t</main>',
		'}',
	].join('\n');

// Short-lived garbage between the wait and the read makes a collection likely while other pages are in flight.
const asked = [
	"import { useRequest } from 'nitro/context';",
	'',
	'const whose = (part: string) => {',
	'\ttry {',
	"\t\treturn part + ':' + new URL(useRequest().url).searchParams.get('id');",
	'\t} catch {',
	"\t\treturn part + ':lost';",
	'\t}',
	'};',
	'',
	'export async function askedBy(part: string, gate: string): Promise<string> {',
	'\tconst before = whose(part);',
	'\tawait fetch(gate).then((answer) => answer.text());',
	'\tlet garbage: object[] | undefined = [];',
	'\tfor (let index = 0; index < 300_000; index++) garbage.push({ index });',
	'\tgarbage = undefined;',
	'\tawait new Promise((resolve) => setTimeout(resolve, 1));',
	'\tconst after = whose(part);',
	"\treturn before === after ? after : before + '/' + after;",
	'}',
].join('\n');

const roots: string[] = [];

async function buildApp(preset: string, gateUrl: string): Promise<string> {
	const root = await mkdtemp(join(tmpdir(), `markless-request-context-${preset}-`));
	roots.push(root);
	await cp(
		resolve(import.meta.dirname, '../fixtures/prerender-app/document.tsrx'),
		join(root, 'document.tsrx'),
	);
	await mkdir(join(root, 'pages'), { recursive: true });
	await mkdir(join(root, 'server'), { recursive: true });
	await writeFile(join(root, 'pages/whose.tsrx'), page(gateUrl));
	await writeFile(join(root, 'server/asked.ts'), asked);
	await writeFile(
		join(root, 'package.json'),
		'{ "name": "markless-request-context", "private": true, "type": "module" }\n',
	);
	await mkdir(join(root, 'node_modules/@markless'), { recursive: true });
	for (const pkg of ['core', 'router'])
		await symlink(join(packagesRoot, pkg), join(root, 'node_modules/@markless', pkg), 'dir');
	await symlink(
		resolve(packagesRoot, 'router/node_modules/nitro'),
		join(root, 'node_modules/nitro'),
		'dir',
	);
	await buildFixture({
		root,
		nitro: {
			preset,
			experimental: { asyncContext: true },
			// Nitro defaults to today's date, which the pinned wrangler's workerd refuses once UTC passes its release day.
			...(preset === 'cloudflare-module' && { compatibilityDate: '2026-10-01' }),
		},
	});
	return root;
}

function startWrangler(root: string): Promise<{ origin: string; worker: ChildProcess }> {
	const worker = spawn(
		wrangler,
		[
			'dev',
			'--config',
			join(root, '.output/server/wrangler.json'),
			'--ip',
			'127.0.0.1',
			'--port',
			'0',
			'--inspector-port',
			'0',
			'--show-interactive-dev-session=false',
		],
		{
			cwd: root,
			env: { ...process.env, WRANGLER_SEND_METRICS: 'false', CI: '1' },
			stdio: ['ignore', 'pipe', 'pipe'],
		},
	);
	let output = '';
	return new Promise((ready, fail) => {
		const read = (chunk: Buffer) => {
			output += chunk.toString();
			const listening = /Ready on (http:\/\/\S+)/.exec(output);
			if (listening) ready({ origin: listening[1]!, worker });
		};
		worker.stdout!.on('data', read);
		worker.stderr!.on('data', read);
		worker.once('exit', (code) => fail(new Error(`wrangler dev exited (${code}):\n${output}`)));
	});
}

type Load = { readonly id: string; readonly status: number; readonly html: string };

// The next page is asked for once this one's head arrives, so a burst cannot overflow the server's listen backlog.
function load(url: string, id: string, answered: () => void): Promise<Load> {
	return new Promise((done, fail) => {
		const request = get(url, { agent: false }, (response) => {
			answered();
			let html = '';
			response.setEncoding('utf8');
			response.on('data', (chunk: string) => (html += chunk));
			response.on('end', () => done({ id, status: response.statusCode!, html }));
		});
		request.on('error', (error) => {
			answered();
			fail(error);
		});
	});
}

/** Loads the page once per id, all in flight at once, and returns each page that saw any request but its own. */
async function loadsThatSawAnotherRequest(origin: string) {
	holding = true;
	const loads: Promise<Load>[] = [];
	for (let index = 0; index < LOADS; index++) {
		const id = `p${index}`;
		await new Promise<void>((answered) =>
			loads.push(load(`${origin}/whose?id=${id}`, id, answered)),
		);
	}
	releaseLate();
	const pages = (await Promise.all(loads)).map(({ id, status, html }) => ({
		id,
		status,
		streamed: html.includes('late pending'),
		seen: [...new Set(html.match(/\b(?:shell|late|nested):[\w/:]+/g))].toSorted(),
	}));
	expect(pages.filter((page) => page.streamed)).toHaveLength(LOADS);
	return pages.filter(
		({ id, status, seen }) =>
			status !== 200 || seen.join(' ') !== `late:${id} nested:${id} shell:${id}`,
	);
}

beforeAll(async () => {
	await new Promise<void>((listening) => gate.listen(0, '127.0.0.1', listening));
});

afterAll(async () => {
	releaseLate();
	gate.close();
	for (const root of roots) await rm(root, { recursive: true, force: true });
});

const gateUrl = () => `http://127.0.0.1:${(gate.address() as AddressInfo).port}/`;

describe('a Node server', () => {
	let server: BuiltServer | undefined;
	beforeAll(async () => {
		const root = await buildApp('node-server', gateUrl());
		server = await startBuiltServer(join(root, '.output/server/index.mjs'), { cwd: root });
	}, 240_000);
	afterAll(() => server?.close());

	test('every part of 200 concurrent page loads, streamed arms included, reads its own request', async () => {
		expect(await loadsThatSawAnotherRequest(server!.origin)).toEqual([]);
	});
});

describe('a Worker on local workerd', () => {
	let worker: ChildProcess | undefined;
	let origin = '';
	beforeAll(async () => {
		const root = await buildApp('cloudflare-module', gateUrl());
		({ origin, worker } = await startWrangler(root));
	}, 240_000);
	afterAll(() => {
		worker?.kill();
	});

	test('every part of 200 concurrent page loads, streamed arms included, reads its own request', async () => {
		expect(await loadsThatSawAnotherRequest(origin)).toEqual([]);
	});
});
