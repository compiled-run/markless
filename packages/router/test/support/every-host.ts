import { createHash } from 'node:crypto';
import { spawn } from 'node:child_process';
import { constants } from 'node:fs';
import { cp, mkdir, readdir, rm, writeFile } from 'node:fs/promises';
import { join, resolve } from 'pathe';
import { HOST_STARTS, type HostStart } from './hosts.ts';

const STAND_IN = join(import.meta.dirname, 'host-stand-in.mjs');
const WRANGLER = resolve(import.meta.dirname, '../../node_modules/.bin/wrangler');
const START_TIMEOUT_MS = 40_000;
const VISITOR = 'Ada';

export const HOSTS_WITH_APPS = Object.entries(HOST_STARTS).flatMap(([preset, start]) =>
	'by' in start ? [{ preset, start }] : [],
);

/** Adds what each host is asked for: a page whose computed calls server code with a Node module, and an API route. */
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
						? await visit(copy, host.start).catch((error: unknown) => [String(error)])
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

async function visit(app: string, start: HostStart): Promise<string[]> {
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
	if (!hello.text.includes(createHash('sha256').update(VISITOR).digest('hex')))
		problems.push(`the page that calls server code answered ${hello.status}: ${hello.text.slice(0, 300)}`);
	const api = await get('/api/host-check');
	if (!api.text.includes('"host":"answers"')) problems.push(`the API route answered ${api.status}`);
	const missing = await get('/no-such-page');
	if (missing.status !== 404) problems.push(`a page that does not exist answered ${missing.status}`);
	return problems;
}
