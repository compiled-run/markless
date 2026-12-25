// One T3 Code server with the devReplay agent, T3's own web app and agent-chat's dev server, all on scratch data and free ports.
import { type ChildProcess, execFile, spawn } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:net';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';

const run = promisify(execFile);
const app = dirname(dirname(fileURLToPath(import.meta.url)));
export const T3_CHECKOUT = join(process.env.HOME ?? '', 'src/t3code-v0.1.17');
const T3_COMMIT = '7d83e0cad934e53da313b1e4e410695d9706669d';
export const STEP_TIMEOUT = 60_000;
export const PROJECT_NAME = 'demo-project';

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

/** The script T3 runs in each new worktree: a setting of the server, which reads the file again when it changes. */
export function writeSetupScript(base: string, command: string): void {
	const file = join(base, 'userdata/settings.json');
	const settings = existsSync(file) ? JSON.parse(readFileSync(file, 'utf8')) : {};
	writeFileSync(`${file}.new`, JSON.stringify({ ...settings, defaultProjectScripts: command === '' ? [] : [{ id: 'prepare', name: 'Prepare', icon: 'configure', runOnWorktreeCreate: true, command }] }));
	renameSync(`${file}.new`, file);
}

export async function startStack(options: { readonly t3: string; readonly keep: boolean; readonly isRepository?: boolean }) {
	const scratch = mkdtempSync(join(tmpdir(), 'agent-chat-t3-'));
	const home = join(scratch, 'home');
	const base = join(scratch, 'base');
	const project = join(scratch, PROJECT_NAME);
	for (const dir of [home, base, project]) mkdirSync(dir, { recursive: true });
	if (options.isRepository !== false) await run('git', ['init', '-q'], { cwd: project });
	writeFileSync(join(project, 'README.md'), '# demo project\n');

	// No real agent and no sign-in can be reached: a scratch HOME and only node and system folders on PATH.
	const sandboxEnv = { HOME: home, PATH: `${dirname(process.execPath)}:/usr/bin:/bin` };
	const t3Port = await freePort();
	const t3WebPort = await freePort();
	const appPort = await freePort();
	const t3 = options.t3;
	const head = (await run('git', ['rev-parse', 'HEAD'], { cwd: t3 })).stdout.trim();
	if (head !== T3_COMMIT) throw new Error(`${t3} is at ${head}, not ${T3_COMMIT}`);
	const cli = (command: string[], rest: string[] = []) =>
		run(process.execPath, ['apps/server/src/bin.ts', ...command, '--base-dir', base, ...rest], { cwd: t3, env: sandboxEnv });

	start('T3 web', join(t3, 'apps/web/node_modules/.bin/vp'), ['dev', '--host', '127.0.0.1', '--port', String(t3WebPort), '--strictPort'], {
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
	start('agent-chat dev server', join(app, 'node_modules/.bin/vp'), ['dev', '--host', '127.0.0.1', '--port', String(appPort), '--strictPort'], {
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
	const appOrigin = `http://127.0.0.1:${appPort}`;
	const t3Origin = `http://127.0.0.1:${t3WebPort}`;
	await Promise.all([waitForHttp(`${appOrigin}/pair`), waitForHttp(`${t3Origin}/`)]);
	const environment = (await (await fetch(`http://127.0.0.1:${t3Port}/.well-known/t3/environment`)).json()) as { environmentId: string };
	const mintToken = async () => {
		const printed = (await cli(['pair'])).stdout;
		const line = printed.split('\n').find((entry) => entry.startsWith('Token:'));
		if (line === undefined) throw new Error('t3 pair printed no token');
		return line.slice('Token:'.length).trim();
	};

	return {
		project,
		appOrigin,
		t3Origin,
		t3ThreadUrl: (threadId: string) => `${t3Origin}/${environment.environmentId}/${encodeURIComponent(threadId)}`,
		seed,
		mintToken,
		setupScript: (command: string) => writeSetupScript(base, command),
		async stop() {
			await Promise.all(stopChildren());
			if (options.keep) console.log(`kept ${scratch}`);
			else rmSync(scratch, { recursive: true, force: true });
		},
	};
}
