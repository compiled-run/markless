import { cp, mkdir, mkdtemp, readFile, rm, symlink, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'pathe';
import { afterAll, beforeAll, expect, test, vi } from 'vitest';
import { startBuiltServer, type BuiltServer } from '../../../../scripts/test-utils/built-server.ts';
import { buildFixture } from '../support/fixture-build.ts';
import { startFixtureDev } from '../support/fixture-dev.ts';

// fetch('/api/…') in a computed value asks this app's own endpoint while the page renders on the server, as it does in the browser.

vi.setConfig({ testTimeout: 30_000 });

const packagesRoot = resolve(import.meta.dirname, '../../..');

const files = {
	'api/todos.get.ts': [
		"import type { EndpointHttpContext } from '@markless/router';",
		'export default async function list({ request, url }: EndpointHttpContext) {',
		"\tconst wait = Number(url.searchParams.get('wait') ?? 0);",
		'\tif (wait) await new Promise((resolve) => setTimeout(resolve, wait));',
		"\tconst visitor = /visitor=(\\w+)/.exec(request.headers.get('cookie') ?? '')?.[1] ?? 'nobody';",
		"\treturn Response.json([{ id: 1, title: `${url.searchParams.get('part')} for ${visitor}` }]);",
		'}',
	].join('\n'),
	'api/moved.get.ts': [
		'export default function moved() {',
		"\treturn new Response(null, { status: 302, headers: { location: '/api/todos?part=moved' } });",
		'}',
	].join('\n'),
	'todos.ts': [
		'export type Todo = { id: number; title: string };',
		'export async function todosAt(address: string, init?: RequestInit): Promise<Todo[]> {',
		'\tawait new Promise((resolve) => setTimeout(resolve, 1));',
		'\treturn (await fetch(address, init)).json();',
		'}',
	].join('\n'),
	'late.tsui': [
		"import { computed } from '@markless/core';",
		"import { todosAt } from './todos.ts';",
		'export default function Late() @{',
		"\tconst inner = computed(async () => await todosAt('/api/todos?part=inner'));",
		'\t@try {',
		'\t\t<b>{inner[0].title}</b>',
		'\t} @pending {',
		'\t\t<b>inner pending</b>',
		'\t} @catch (error) {',
		'\t\t<b>{error.message}</b>',
		'\t}',
		'}',
	].join('\n'),
	'pages/index.tsui': [
		"import { computed } from '@markless/core';",
		"import Late from '../late.tsui';",
		"import { todosAt } from '../todos.ts';",
		"type Todo = { id: number; title: string };",
		'export default function Todos() @{',
		"\tconst todos = computed(async () => (await fetch('/api/todos?part=first')).json() as Promise<Todo[]>);",
		"\tconst late = computed(async () => await todosAt('/api/todos?part=late&wait=300'));",
		"\tconst moved = computed(async () => await todosAt('/api/moved'));",
		"\tconst anonymous = computed(async () => await todosAt('api/todos?part=anonymous', { credentials: 'omit' }));",
		'\t<main>',
		'\t@try {',
		'\t\t<ul>',
		'\t\t\t@for (const todo of todos; key todo.id) {',
		'\t\t\t\t<li>{todo.title}</li>',
		'\t\t\t}',
		'\t\t</ul>',
		'\t} @pending {',
		'\t\t<p>Loading</p>',
		'\t} @catch (error) {',
		'\t\t<p>{error.message}</p>',
		'\t}',
		'\t@try {',
		'\t\t<section>',
		'\t\t\t<i>{late[0].title}</i>',
		'\t\t\t<i>{moved[0].title}</i>',
		'\t\t\t<i>{anonymous[0].title}</i>',
		'\t\t\t<Late />',
		'\t\t</section>',
		'\t} @pending {',
		'\t\t<p>late pending</p>',
		'\t} @catch (error) {',
		'\t\t<p>{error.message}</p>',
		'\t}',
		'\t</main>',
		'}',
	].join('\n'),
	'pages/fixed.tsui': [
		"import { computed } from '@markless/core';",
		"import { todosAt } from '../todos.ts';",
		'export default function Fixed() @{',
		"\tconst todos = computed(async () => await todosAt('/api/todos?part=first'));",
		'\t@try {',
		'\t\t<b>{todos[0].title}</b>',
		'\t} @pending {',
		'\t\t<b>pending</b>',
		'\t} @catch (error) {',
		'\t\t<b>{error.message}</b>',
		'\t}',
		'}',
	].join('\n'),
	'middleware/visit.ts': [
		"import type { MiddlewareHttpContext } from '@markless/router';",
		'let visits = 0;',
		'export default function visit(http: MiddlewareHttpContext) {',
		"\tif (http.url.pathname === '/visit' && !http.request.headers.get('cookie')?.includes('visitor='))",
		"\t\thttp.response.headers.append('set-cookie', `visitor=new${++visits}; Path=/`);",
		"\tif (http.url.pathname === '/visit' && http.url.searchParams.has('leave'))",
		"\t\thttp.response.headers.append('set-cookie', 'visitor=; Path=/; Max-Age=0');",
		'}',
	].join('\n'),
	'pages/visit.tsui': [
		"import { computed } from '@markless/core';",
		"import { todosAt } from '../todos.ts';",
		'export default function Visit() @{',
		"\tconst first = computed(async () => await todosAt('/api/todos?part=first'));",
		"\tconst late = computed(async () => await todosAt('/api/todos?part=late&wait=300'));",
		'\t<main>',
		'\t@try {',
		'\t\t<b>{first[0].title}</b>',
		'\t} @pending {',
		'\t\t<b>pending</b>',
		'\t}',
		'\t@try {',
		'\t\t<b>{late[0].title}</b>',
		'\t} @pending {',
		'\t\t<b>late pending</b>',
		'\t}',
		'\t</main>',
		'}',
	].join('\n'),
	'package.json': '{ "name": "markless-page-relative-fetch", "private": true, "type": "module" }\n',
};

let root = '';
let server: BuiltServer | undefined;

beforeAll(async () => {
	root = await mkdtemp(join(tmpdir(), 'markless-page-relative-fetch-'));
	await cp(
		resolve(import.meta.dirname, '../fixtures/prerender-app/document.tsui'),
		join(root, 'document.tsui'),
	);
	for (const [file, source] of Object.entries(files)) {
		await mkdir(dirname(join(root, file)), { recursive: true });
		await writeFile(join(root, file), source);
	}
	await mkdir(join(root, 'node_modules/@markless'), { recursive: true });
	for (const pkg of ['core', 'router'])
		await symlink(join(packagesRoot, pkg), join(root, 'node_modules/@markless', pkg), 'dir');
	await buildFixture({ root, nitro: { routeRules: { '/fixed': { prerender: true } } } });
	server = await startBuiltServer(join(root, '.output/server/index.mjs'), { cwd: root });
}, 120_000);

afterAll(async () => {
	await server?.close();
	await rm(root, { recursive: true, force: true });
});

const titles = (html: string) => [...new Set(html.match(/\b(?:first|late|moved|anonymous|inner) for \w+/g))].toSorted();

test('each visitor gets a page holding the answers to its own requests, in the streamed parts too', async () => {
	const visitors = Array.from({ length: 20 }, (_, index) => `v${index}`);
	const pages = await Promise.all(
		visitors.map(async (visitor) => {
			const html = await (
				await fetch(server!.origin, { headers: { cookie: `visitor=${visitor}` } })
			).text();
			return { streamed: html.includes('late pending'), titles: titles(html) };
		}),
	);
	expect(pages).toEqual(
		visitors.map((visitor) => ({
			streamed: true,
			titles: [
				'anonymous for nobody',
				`first for ${visitor}`,
				`inner for ${visitor}`,
				`late for ${visitor}`,
				`moved for ${visitor}`,
			],
		})),
	);
});

async function firstVisit(origin: string) {
	const response = await fetch(`${origin}/visit`);
	const visitor = /visitor=(\w+)/.exec(response.headers.getSetCookie().join())?.[1];
	expect(visitor).toMatch(/^new\d+$/);
	expect(titles(await response.text())).toEqual([`first for ${visitor}`, `late for ${visitor}`]);
	const leaving = await fetch(`${origin}/visit?leave`, { headers: { cookie: 'visitor=ann' } });
	expect(titles(await leaving.text())).toEqual(['first for nobody', 'late for nobody']);
}

test('on a first visit the page asks as the visitor middleware has just made', async () => {
	await firstVisit(server!.origin);
});

test('the dev server answers a page the same way', async () => {
	const dev = await startFixtureDev(root);
	try {
		await firstVisit(dev.origin);
		const html = await (await fetch(dev.origin, { headers: { cookie: 'visitor=ann' } })).text();
		expect(titles(html), dev.output()).toEqual([
			'anonymous for nobody',
			'first for ann',
			'inner for ann',
			'late for ann',
			'moved for ann',
		]);
	} finally {
		await dev.close();
	}
});

test('a page written at build time holds the answer', async () => {
	const html = await readFile(join(root, '.output/public/fixed/index.html'), 'utf8');
	expect(titles(html)).toEqual(['first for nobody']);
});

test('a page without a cookie sends none', async () => {
	const html = await (await fetch(server!.origin)).text();
	expect(titles(html)).toContain('first for nobody');
	expect(html).not.toContain('Failed to parse URL');
});
