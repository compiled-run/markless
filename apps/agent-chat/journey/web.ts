// Drives agent-chat and T3 Code's own web app against one T3 Code server running the devReplay agent.
import { type ChildProcess, execFile, spawn } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:net';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs, promisify } from 'node:util';
import { chromium, type Browser, type Page } from 'playwright';

const run = promisify(execFile);
const app = dirname(dirname(fileURLToPath(import.meta.url)));
const { values } = parseArgs({
	options: {
		runs: { type: 'string', default: '1' },
		t3: { type: 'string', default: join(process.env.HOME ?? '', 'src/t3code') },
		out: { type: 'string', default: join(tmpdir(), 'agent-chat-journey') },
		keep: { type: 'boolean', default: false },
	},
});
const T3_COMMIT = 'bc3d093280be6a2eb4d301d59f0541c23a052021';
const WIDTHS = [1280, 390] as const;
const STEP_TIMEOUT = 60_000;

const children: ChildProcess[] = [];
function stopChildren(): Promise<void>[] {
	return children.splice(0).map((child) => {
		child.stdout?.removeAllListeners('data');
		child.stderr?.removeAllListeners('data');
		if (child.pid === undefined || child.exitCode !== null) return Promise.resolve();
		const exited = new Promise<void>((resolve) => child.once('exit', () => resolve()));
		try {
			process.kill(-child.pid, 'SIGTERM');
		} catch {}
		return Promise.race([exited, new Promise<void>((resolve) => setTimeout(resolve, 10_000))]);
	});
}
process.on('exit', stopChildren);
process.on('SIGINT', () => process.exit(130));

function freePort(): Promise<number> {
	return new Promise((resolve, reject) => {
		const server = createServer();
		server.once('error', reject);
		server.listen(0, '127.0.0.1', () => {
			const address = server.address();
			server.close(() => resolve(typeof address === 'object' && address ? address.port : 0));
		});
	});
}

function start(name: string, command: string, args: string[], options: { cwd: string; env: NodeJS.ProcessEnv; log: string }) {
	const child = spawn(command, args, { cwd: options.cwd, env: options.env, detached: true, stdio: ['ignore', 'pipe', 'pipe'] });
	children.push(child);
	let output = '';
	const append = (chunk: Buffer) => {
		output += chunk.toString();
		writeFileSync(options.log, output);
	};
	child.stdout!.on('data', append);
	child.stderr!.on('data', append);
	return {
		child,
		output: () => output,
		async waitFor(predicate: (text: string) => boolean, timeoutMs = STEP_TIMEOUT): Promise<string> {
			const until = Date.now() + timeoutMs;
			while (!predicate(output)) {
				if (child.exitCode !== null) throw new Error(`${name} exited with ${child.exitCode}; see ${options.log}`);
				if (Date.now() > until) throw new Error(`${name} did not become ready; see ${options.log}`);
				await new Promise((resolve) => setTimeout(resolve, 100));
			}
			return output;
		},
	};
}

async function waitForHttp(url: string): Promise<void> {
	const until = Date.now() + STEP_TIMEOUT;
	while (Date.now() < until) {
		try {
			const response = await fetch(url);
			if (response.status < 500) return;
		} catch {}
		await new Promise((resolve) => setTimeout(resolve, 200));
	}
	throw new Error(`${url} never answered`);
}

type Check = { readonly step: string; readonly width: number; readonly ok: boolean; readonly detail: string };

async function settle(page: Page): Promise<void> {
	await page.waitForLoadState('networkidle', { timeout: 15_000 }).catch(() => {});
	await page.waitForTimeout(1500);
}

async function shoot(page: Page, dir: string, name: string): Promise<string> {
	const path = join(dir, `${name}.png`);
	await page.screenshot({ path, fullPage: true });
	return path;
}

async function journeyRun(index: number, browser: Browser): Promise<Check[]> {
	const scratch = mkdtempSync(join(tmpdir(), 'agent-chat-t3-'));
	const shots = join(values.out, `run-${index}`);
	mkdirSync(shots, { recursive: true });
	const home = join(scratch, 'home');
	const base = join(scratch, 'base');
	const project = join(scratch, 'demo-project');
	for (const dir of [home, base, project]) mkdirSync(dir, { recursive: true });
	await run('git', ['init', '-q'], { cwd: project });
	writeFileSync(join(project, 'README.md'), '# demo project\n');

	// No real agent and no sign-in can be reached: a scratch HOME and only node and system folders on PATH.
	const sandboxEnv = { HOME: home, PATH: `${dirname(process.execPath)}:/usr/bin:/bin` };
	const t3Port = await freePort();
	const t3WebPort = await freePort();
	const appPort = await freePort();
	const t3 = values.t3;
	const head = (await run('git', ['rev-parse', 'HEAD'], { cwd: t3 })).stdout.trim();
	if (head !== T3_COMMIT) throw new Error(`${t3} is at ${head}, not ${T3_COMMIT}`);
	const cli = (command: string[], rest: string[] = []) =>
		run(process.execPath, ['apps/server/src/bin.ts', ...command, '--base-dir', base, ...rest], { cwd: t3, env: sandboxEnv });

	const t3Web = start('T3 web', join(t3, 'apps/web/node_modules/.bin/vp'), ['dev', '--host', '127.0.0.1', '--port', String(t3WebPort), '--strictPort'], {
		cwd: join(t3, 'apps/web'),
		env: { ...sandboxEnv, PORT: String(t3WebPort), T3CODE_PORT: String(t3Port) },
		log: join(scratch, 't3-web.log'),
	});
	const server = start(
		'T3 server',
		process.execPath,
		['apps/server/src/bin.ts', 'serve', '--mode', 'web', '--port', String(t3Port), '--base-dir', base, '--dev-url', `http://127.0.0.1:${t3WebPort}`, '--no-browser', project],
		{ cwd: t3, env: sandboxEnv, log: join(scratch, 't3-server.log') },
	);
	const appServer = start('agent-chat dev server', join(app, 'node_modules/.bin/vp'), ['dev', '--host', '127.0.0.1', '--port', String(appPort), '--strictPort'], {
		cwd: app,
		env: { ...process.env, AGENT_CHAT_SERVER: `http://127.0.0.1:${t3Port}` },
		log: join(scratch, 'agent-chat.log'),
	});
	await server.waitFor((text) => text.includes('T3 Code server is ready.'));
	await cli(['project', 'add'], [project]);
	// The devReplay agent lists its scenarios a moment after the server is ready, so the first start can be refused.
	const seed = async (model: string, title: string, message: string) => {
		const until = Date.now() + STEP_TIMEOUT;
		for (;;) {
			try {
				const started = await cli(['thread', 'start'], ['--provider', 'devReplay', '--model', model, '--title', title, '--wait', '--json', project, message]);
				return JSON.parse(started.stdout) as { threadId: string; status: string };
			} catch (error) {
				const stderr = (error as { stderr?: string }).stderr ?? '';
				if (!stderr.includes('is not advertised') || Date.now() > until) throw error;
				await new Promise((resolve) => setTimeout(resolve, 500));
			}
		}
	};
	const showcase = await seed('showcase', 'Showcase', 'Show me what you can do');
	const commandOutput = await seed('command-output', 'Command output', 'Run a command');
	const appOrigin = `http://127.0.0.1:${appPort}`;
	const t3Origin = `http://127.0.0.1:${t3WebPort}`;
	await Promise.all([waitForHttp(`${appOrigin}/pair`), waitForHttp(`${t3Origin}/`)]);
	const environment = (await (await fetch(`http://127.0.0.1:${t3Port}/.well-known/t3/environment`)).json()) as { environmentId: string };
	const projectName = 'demo-project';

	const checks: Check[] = [];
	const check = (step: string, width: number, ok: boolean, detail: string) => {
		checks.push({ step, width, ok, detail });
		console.log(`${ok ? 'pass' : 'FAIL'} run ${index} ${width}px ${step}: ${detail}`);
	};
	const mintToken = async () => {
		const printed = (await cli(['pair'])).stdout;
		const line = printed.split('\n').find((entry) => entry.startsWith('Token:'));
		if (line === undefined) throw new Error('t3 pair printed no token');
		return line.slice('Token:'.length).trim();
	};

	try {
		for (const width of WIDTHS) {
			const size = { width, height: 900 };
			const ours = await (await browser.newContext({ viewport: size })).newPage();
			const theirs = await (await browser.newContext({ viewport: size })).newPage();
			const shot = (step: string) => Promise.all([shoot(ours, shots, `${width}-${step}-agent-chat`), shoot(theirs, shots, `${width}-${step}-t3-web`)]);

			await ours.goto(`${appOrigin}/pair`);
			await settle(ours);
			await theirs.goto(`${t3Origin}/pair`);
			await settle(theirs);
			await shot('1-pair');
			await ours.getByLabel('Pairing token').fill(await mintToken());
			await ours.getByRole('button', { name: 'Pair' }).click();
			const paired = await ours.waitForURL(`${appOrigin}/`, { timeout: STEP_TIMEOUT }).then(
				() => true,
				() => false,
			);
			check('pairing', width, paired, paired ? 'browser-session cookie set, home page opened' : `stayed on ${ours.url()}`);
			await theirs.getByLabel('Pairing token').fill(await mintToken());
			await theirs.getByRole('button', { name: 'Continue' }).click();
			await theirs.waitForURL((url) => !url.pathname.startsWith('/pair'), { timeout: STEP_TIMEOUT }).catch(() => {});

			const listed = await ours
				.locator('[data-project] li[data-thread]')
				.nth(1)
				.waitFor({ timeout: STEP_TIMEOUT })
				.then(
					() => true,
					() => false,
				);
			const projects = (await ours.locator('[data-project-label]').allTextContents()).join(' / ');
			const threads = await ours.locator('[data-list="threads"]').innerText();
			check(
				'project section lists its threads',
				width,
				listed && projects.includes(projectName) && threads.includes('Showcase') && threads.includes('Command output'),
				`project labels "${projects}", threads "${threads.replaceAll('\n', ' / ')}"`,
			);
			await settle(theirs);
			await shot('2-home');

			const threadUrl = (threadId: string) => `/thread/${encodeURIComponent(threadId)}`;
			const t3ThreadUrl = (threadId: string) => `${t3Origin}/${environment.environmentId}/${encodeURIComponent(threadId)}`;
			await ours.goto(`${appOrigin}${threadUrl(showcase.threadId)}`);
			const replayed = await ours
				.locator('[data-kind="assistant"] p', { hasText: 'I added clamp next to sum and the tests pass.' })
				.waitFor({ timeout: STEP_TIMEOUT })
				.then(
					() => true,
					() => false,
				);
			check('showcase thread shows replayed text', width, replayed, replayed ? 'final reply text visible' : 'reply text missing');
			await theirs.goto(t3ThreadUrl(showcase.threadId));
			await settle(theirs);
			await shot('3-showcase');

			await ours.goto(`${appOrigin}${threadUrl(commandOutput.threadId)}`);
			// T3's feed folds a settled run's work under "Worked for"; open it as a reader would.
			await ours.getByRole('button', { name: /Worked for/ }).click({ timeout: STEP_TIMEOUT });
			const commandRow = ours.locator('[data-kind="command"]', { hasText: 'process.stdout.write' });
			const outputShown = await commandRow
				.locator('[data-role="command-output"]', { hasText: '"requestId":"keep-me"' })
				.waitFor({ timeout: STEP_TIMEOUT })
				.then(
					() => true,
					() => false,
				);
			// The replayed command carries no exit code (no replay transcript records one), so the row says so.
			const exitLine = await commandRow.locator('[data-role="command-exit"]').innerText().catch(() => '');
			check(
				'command-output thread shows command, output and exit code',
				width,
				outputShown && exitLine.startsWith('Exit code: '),
				`command and output ${outputShown ? 'shown' : 'missing'}; "${exitLine}"`,
			);
			await theirs.goto(t3ThreadUrl(commandOutput.threadId));
			await settle(theirs);
			await theirs.getByRole('button', { name: /Worked for/ }).click({ timeout: 10_000 }).catch(() => {});
			await theirs.waitForTimeout(800);
			await shot('4-command-output');

			await ours.goto(`${appOrigin}/`);
			await ours.locator('[data-list="threads"] li').first().waitFor({ timeout: STEP_TIMEOUT });
			if (width < 768) {
				await ours.getByRole('link', { name: 'New thread' }).click();
				await ours.waitForURL(/\/new\//);
			}
			const composer = ours.getByLabel('Message');
			await composer.waitFor({ state: 'visible', timeout: STEP_TIMEOUT });
			await composer.fill('Show me what you can do');
			await ours.locator('button[aria-label="Send"]:not([disabled])').waitFor({ timeout: STEP_TIMEOUT });
			await theirs.goto(`${t3Origin}/`);
			await settle(theirs);
			await shot('5-compose');
			await ours.getByRole('button', { name: 'Send' }).click();
			await ours.waitForURL(/\/thread\//, { timeout: STEP_TIMEOUT });

			// Sample every assistant reply by row until the final one is marked done.
			const samples = new Map<string, number[]>();
			let done = false;
			let finalKey = '';
			const until = Date.now() + STEP_TIMEOUT;
			while (Date.now() < until && !done) {
				const rows = await ours.locator('[data-kind="assistant"]').evaluateAll((elements) =>
					elements.map((element) => ({
						key: (element as HTMLElement).dataset.key ?? '',
						length: element.querySelector('[data-role="assistant-text"]')?.textContent?.length ?? 0,
						streaming: (element as HTMLElement).dataset.streaming === 'true',
						final: [...element.querySelectorAll('[data-md="heading"]')].some((heading) => heading.textContent?.trim() === 'Done'),
					})),
				);
				for (const row of rows) {
					const seen = samples.get(row.key) ?? [];
					if (row.length > 0 && seen.at(-1) !== row.length) seen.push(row.length);
					samples.set(row.key, seen);
					if (row.final && !row.streaming) {
						done = true;
						finalKey = row.key;
					}
				}
				await ours.waitForTimeout(25);
			}
			const lengths = samples.get(finalKey) ?? [];
			const growing = lengths.length >= 2 && lengths.every((length, at) => at === 0 || length > lengths[at - 1]!);
			check(
				'new thread reply grows from text-delta items, then done',
				width,
				done && growing && lengths.length >= 3,
				`lengths ${lengths.join(' → ')}${done ? ' (done)' : ' (never marked done)'}`,
			);
			const newThreadId = decodeURIComponent(new URL(ours.url()).pathname.split('/').at(-1) ?? '');
			await theirs.goto(t3ThreadUrl(newThreadId));
			await settle(theirs);
			await shot('6-reply-done');
			await ours.context().close();
			await theirs.context().close();
		}
	} finally {
		await Promise.all(stopChildren());
		if (!values.keep) rmSync(scratch, { recursive: true, force: true });
		else console.log(`kept ${scratch}`);
	}
	console.log(`screenshots in ${shots}`);
	void appServer;
	void t3Web;
	return checks;
}

const browser = await chromium.launch();
let failed = 0;
try {
	for (let index = 1; index <= Number(values.runs); index += 1) {
		const checks = await journeyRun(index, browser);
		failed += checks.filter((entry) => !entry.ok).length;
	}
} finally {
	await browser.close();
	await Promise.all(stopChildren());
}
console.log(failed === 0 ? 'journey passed' : `journey failed: ${failed} checks`);
process.exit(failed === 0 ? 0 : 1);
