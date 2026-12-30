// A brand-new app in a home of its own, for a guide's script to follow the guide in and keep what the terminal said.
import { spawn, spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:net';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { stripVTControlCharacters } from 'node:util';
import { deployScript, MANAGERS } from '../../components/figures/guide/managers.ts';

const freePort = () =>
	new Promise((resolve) => {
		const server = createServer().listen(0, () => {
			const { port } = server.address();
			server.close(() => resolve(port));
		});
	});

export function newApp(name, guide, packed) {
	const home = mkdtempSync(join(tmpdir(), `guide-${name}-`));
	const app = join(home, 'my-app');
	// Never an account signed in on this machine.
	const env = { ...process.env, HOME: home, npm_config_cache: join(process.env.HOME, '.npm'), NO_COLOR: '1', FORCE_COLOR: '0' };
	const output = [];

	function run(command, { cwd = app, input } = {}) {
		const { status, stdout, stderr } = spawnSync(command, { cwd, env, input, shell: true, encoding: 'utf8' });
		const text = stripVTControlCharacters(stdout + stderr);
		output.push(`$ ${command}`, text);
		if (status !== 0) throw new Error(`${command} failed:\n${text}`);
		return text;
	}

	const write = (path, text) => {
		mkdirSync(dirname(join(app, path)), { recursive: true });
		writeFileSync(join(app, path), text);
	};
	const change = (path, edit) => write(path, edit(readFileSync(join(app, path), 'utf8')));

	/** The guide's own code block with these words in it, so what a reader copies is what runs. */
	const block = (words) => {
		const found = readFileSync(guide, 'utf8').split('```').filter((code, at) => at % 2 === 1 && code.includes(words));
		if (found.length !== 1) throw new Error(`${found.length} code blocks in ${guide} say "${words}".`);
		return found[0].slice(found[0].indexOf('\n') + 1);
	};

	/** Runs the app on this machine for as long as `check` takes. */
	async function locally(command, check) {
		output.push(`$ ${command}`);
		const port = await freePort();
		const running = spawn(command.replace('$PORT', port), { cwd: app, env: { ...env, PORT: port }, shell: true, detached: true, stdio: 'ignore' });
		try {
			await check(`http://localhost:${port}/`);
		} finally {
			// An app with a Postgres connection open does not end when asked to.
			process.kill(-running.pid, 'SIGKILL');
		}
	}

	run('npx --yes create-markless@latest my-app --yes --no-git', { cwd: home });
	if (packed) {
		change('package.json', (text) => {
			const manifest = JSON.parse(text);
			for (const pack of readdirSync(packed)) {
				const each = '@markless/' + pack.replace(/^markless-|-\d.*$/g, '');
				const kind = ['dependencies', 'devDependencies'].find((group) => each in manifest[group]) ?? 'overrides';
				manifest[kind] ??= {};
				manifest[kind][each] = `file:${resolve(packed, pack)}`;
			}
			return JSON.stringify(manifest, null, 2);
		});
		rmSync(join(app, 'node_modules'), { recursive: true, force: true });
		rmSync(join(app, 'package-lock.json'), { force: true });
		run('npm install');
	}

	return {
		run,
		locally,
		write,
		change,
		block,
		/** Gives package.json the Cloudflare guide's `deploy` command. */
		addDeploy() {
			change('package.json', (text) => {
				const manifest = JSON.parse(text);
				manifest.scripts.deploy = deployScript(MANAGERS[0]);
				return JSON.stringify(manifest, null, 2);
			});
		},
		/** Keeps what the terminal said, without the account's name and claim link: whoever has the link owns the app. */
		save(account) {
			const kept = output.join('\n').split('\n').filter((line) => !/^\+ |claim|Account:|[│├┌└]|\/private\/|\/var\//i.test(line));
			writeFileSync(`scripts/guides/${name}.txt`, kept.join('\n').replaceAll(account, 'your-name').replaceAll(/[ \t]+$/gm, ''));
		},
		remove: () => rmSync(home, { recursive: true, force: true, maxRetries: 3 }),
	};
}

/** Opens the page until it says this: a new version takes a moment to reach every machine. */
export async function visit(tab, address, heading) {
	for (let tries = 0; tries < 40; tries += 1) {
		await tab.goto(address).catch(() => {});
		if (await tab.locator('h1', { hasText: heading }).waitFor({ timeout: 700 }).then(() => true, () => false)) return;
	}
	throw new Error(`${address} never showed "${heading}".`);
}
