#!/usr/bin/env node
// markless.dev deploy. See README.md beside this file for the commands and what each costs.
// Usage: node website/scripts/deploy/deploy.mjs go [--yes-owner-said-deploy]
//        node website/scripts/deploy/deploy.mjs ready [--on mini-1]
//        node website/scripts/deploy/deploy.mjs snapshot build check [--fresh] [--art]
//        node website/scripts/deploy/deploy.mjs check --origin https://<preview>.workers.dev
//        node website/scripts/deploy/deploy.mjs upload --yes-owner-said-deploy
//        node website/scripts/deploy/deploy.mjs promote <version-id> --yes-owner-said-deploy
import { spawn, spawnSync } from 'node:child_process';
import {
	closeSync,
	copyFileSync,
	existsSync,
	mkdirSync,
	mkdtempSync,
	openSync,
	readFileSync,
	readdirSync,
	rmSync,
	writeFileSync,
	writeSync,
} from 'node:fs';
import { homedir, tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { stripTrials } from './strip-trials.mjs';
import { running, runCheck, servePreview, stopRunning } from './check.mjs';

const HERE = dirname(fileURLToPath(import.meta.url));
const SCRIPT = fileURLToPath(import.meta.url);
const REPO = resolve(HERE, '../../..');
const TREE = resolve(
	process.env.MARKLESS_DEPLOY_TREE ?? join(homedir(), 'wt/markless/site-deploy'),
);
const SITE = join(TREE, 'website');
const STATE = join(TREE, '.deploy');
const WRANGLER = ['--yes', 'wrangler@4.156.0'];
const WORKER = 'markless-website';
const OWNER_SAID = '--yes-owner-said-deploy';
// The mini's own clone, relative to its home folder; `ready --on <host>` builds and checks there.
const REMOTE_TREE = 'deploy/markless';

const args = process.argv.slice(2);
const flag = (name) => args.includes(name);
const option = (name) => {
	const at = args.indexOf(name);
	return at >= 0 ? args[at + 1] : undefined;
};

// `ready` sends everything but its one result line to .deploy/ready.log.
let out = 1;
const say = (...parts) => writeSync(out, parts.join(' ') + '\n');

function run(cmd, cmdArgs, { cwd = REPO, env, capture = false, allowFail = false, input } = {}) {
	const result = spawnSync(cmd, cmdArgs, {
		cwd,
		env: { ...process.env, ...env },
		encoding: 'utf8',
		input,
		stdio: [
			input === undefined ? 'ignore' : 'pipe',
			capture ? 'pipe' : out,
			out === 1 ? 'inherit' : out,
		],
		maxBuffer: 256 << 20,
	});
	if (result.status !== 0 && !allowFail)
		throw new Error(`${cmd} ${cmdArgs.join(' ')} exited ${result.status}`);
	return capture ? result.stdout.trim() : result.status;
}
const git = (gitArgs, opts) => run('git', gitArgs, { capture: true, ...opts });

// The owner's checkout is the main worktree, whichever tree this script runs from.
const checkout = () => dirname(git(['rev-parse', '--path-format=absolute', '--git-common-dir']));

const readState = () =>
	existsSync(join(STATE, 'state.json'))
		? JSON.parse(readFileSync(join(STATE, 'state.json'), 'utf8'))
		: {};
const writeState = (patch) => {
	mkdirSync(STATE, { recursive: true });
	writeFileSync(
		join(STATE, 'state.json'),
		JSON.stringify({ ...readState(), ...patch }, null, '\t') + '\n',
	);
};

/** One process at a time in the deploy tree; a lock whose process is gone is taken over. */
function lock() {
	mkdirSync(STATE, { recursive: true });
	const file = join(STATE, 'lock');
	if (existsSync(file)) {
		const holder = Number(readFileSync(file, 'utf8'));
		let alive = false;
		try {
			process.kill(holder, 0);
			alive = holder !== process.pid;
		} catch {}
		if (alive)
			throw Object.assign(new Error(`the deploy tree ${TREE} is in use by pid ${holder}`), {
				busy: true,
			});
	}
	writeFileSync(file, String(process.pid));
	process.once('exit', () => {
		try {
			if (Number(readFileSync(file, 'utf8')) === process.pid) rmSync(file);
		} catch {}
	});
}

/** A commit of origin/main with the checkout's website/ (tracked, modified and untracked, minus its scratch folders) and lockfile; nothing in the checkout changes. */
function takeSnapshot() {
	const root = checkout();
	if (run('git', ['fetch', '--quiet', 'origin', 'main'], { cwd: root, allowFail: true }) !== 0)
		say('could not fetch origin/main; using the origin/main this checkout already has');
	const base = git(['rev-parse', 'origin/main'], { cwd: root });
	const scratch = mkdtempSync(join(tmpdir(), 'deploy-index-'));
	const env = { GIT_INDEX_FILE: join(scratch, 'index') };
	try {
		git(['read-tree', base], { cwd: root, env });
		git(
			[
				'add',
				'-A',
				'--',
				'website',
				'pnpm-lock.yaml',
				':(exclude)website/output',
				':(exclude)website/audio-src',
			],
			{ cwd: root, env },
		);
		const tree = git(['write-tree'], { cwd: root, env });
		const head = git(['rev-parse', 'HEAD'], { cwd: root });
		const commit = git(
			[
				'commit-tree',
				tree,
				'-p',
				base,
				'-m',
				`deploy snapshot of ${root} website/ at ${head} on origin/main ${base}`,
			],
			{ cwd: root },
		);
		return { commit, tree, base, head, root };
	} finally {
		rmSync(scratch, { recursive: true, force: true });
	}
}

const short = (hash) => hash?.slice(0, 10);
const covered = (state) =>
	state.checkedTree &&
	state.checkedTree === state.snapshotTree &&
	state.builtTree === state.snapshotTree;

const steps = {
	async snapshot() {
		const given = option('--commit');
		const snap = given
			? {
					commit: git(['rev-parse', given], { cwd: TREE }),
					tree: git(['rev-parse', `${given}^{tree}`], { cwd: TREE }),
					base: git(['rev-parse', `${given}^`], { cwd: TREE }),
				}
			: takeSnapshot();
		const state = readState();
		const record = {
			snapshot: snap.commit,
			snapshotTree: snap.tree,
			base: snap.base,
			checkoutHead: snap.head ?? null,
			takenAt: new Date().toISOString(),
		};
		if (
			!flag('--fresh') &&
			state.builtTree === snap.tree &&
			state.snapshotTree === snap.tree &&
			existsSync(join(TREE, '.git'))
		) {
			writeState({ ...record, snapshot: state.snapshot });
			return say(
				`snapshot tree ${short(snap.tree)} is the one the last ${covered(state) ? 'passing build and check' : 'build'} covered; deploy tree left as it is`,
			);
		}
		if (existsSync(join(TREE, '.git'))) {
			git(['checkout', '--quiet', '--detach', '--force', snap.commit], { cwd: TREE });
			git(['clean', '-fdq', '-e', '/.deploy/'], { cwd: TREE });
		} else {
			git(['worktree', 'add', '--quiet', '--detach', TREE, snap.commit], { cwd: snap.root });
		}
		writeState({ ...record, builtTree: null, checkedTree: null });
		say(
			`snapshot ${short(snap.commit)} (tree ${short(snap.tree)}) = origin/main ${short(snap.base)} + website/${snap.root ? ` of ${snap.root} (HEAD ${short(snap.head)} and its uncommitted work)` : ''}`,
		);
		run(
			'pnpm',
			[
				'install',
				'--frozen-lockfile',
				'--prefer-offline',
				'--filter',
				'website...',
				'--reporter=silent',
			],
			{ cwd: TREE },
		);
	},

	async build() {
		const state = readState();
		if (
			!flag('--fresh') &&
			state.builtTree === state.snapshotTree &&
			existsSync(join(SITE, '.output/server/wrangler.json'))
		)
			return say(
				`build skipped: the build in ${SITE}/.output already covers snapshot tree ${short(state.snapshotTree)}`,
			);
		writeState({ builtTree: null, checkedTree: null });
		if (flag('--art')) await drawArt();
		const stripped = await stripTrials(SITE);
		say(
			`removed ${stripped.pages} trial pages, ${stripped.tables.cut} trial sound tables (${stripped.tables.deleted} files deleted, the rest still imported by a page's table), ${stripped.sounds.removed} unpicked sound files (kept ${stripped.sounds.kept})`,
		);
		writeFileSync(join(SITE, 'tooling/deploy-cover.ts'), 'export const DEPLOYED = true;\n');
		say('covered Deploying and every section after it with the work in progress sign');
		rmSync(join(SITE, '.output'), { recursive: true, force: true });
		const fresh = !existsSync(join(SITE, 'components/docs/code/generated'));
		let log = await buildSite();
		// A fresh tree's first build can resolve code blocks before tooling/code-blocks.ts has written them; the second sees them.
		if (log.status !== 0 && fresh) log = await buildSite();
		if (log.status !== 0)
			throw Object.assign(
				new Error(
					`the site build exited ${log.status}; full log ${join(STATE, 'build.log')}`,
				),
				buildError(log.text),
			);
		copyFileSync(join(HERE, 'wrangler.json'), join(SITE, '.output/server/wrangler.json'));
		copyFileSync(join(HERE, '_redirects'), join(SITE, '.output/public/_redirects'));
		writeState({ built: new Date().toISOString(), builtTree: state.snapshotTree });
	},

	async check() {
		const origin = option('--origin');
		if (origin)
			return void (await runCheck({ origin, out: join(STATE, 'check-preview'), site: SITE }));
		const state = readState();
		if (!flag('--fresh') && covered(state))
			return say(
				`check skipped: it passed on snapshot tree ${short(state.snapshotTree)} at ${state.checked}`,
			);
		const server = await servePreview(SITE, join(STATE, 'preview.pid'), {
			stderr: out === 1 ? 'inherit' : out,
		});
		try {
			await runCheck({ origin: server.origin, out: join(STATE, 'check'), site: SITE });
		} finally {
			await server.stop();
		}
		writeState({ checked: new Date().toISOString(), checkedTree: state.snapshotTree });
	},

	async upload() {
		if (!flag(OWNER_SAID))
			throw new Error(
				`upload changes the live Worker's versions; run it only when the owner has said to deploy, with ${OWNER_SAID}`,
			);
		const output = run(
			'npx',
			[
				...WRANGLER,
				'versions',
				'upload',
				'--config',
				join(SITE, '.output/server/wrangler.json'),
			],
			{ cwd: join(SITE, '.output'), capture: true },
		);
		say(output);
		const version = output.match(/Version ID:\s*(\S+)/)?.[1];
		const preview = output.match(/Version Preview URL:\s*(\S+)/)?.[1];
		if (!version || !preview) throw new Error('wrangler printed no version id or preview URL');
		writeState({ uploaded: version, preview, uploadedTree: readState().snapshotTree });
		say(`\nversion ${version}\npreview ${preview}`);
	},

	async promote(
		version = args.includes('promote') ? args[args.indexOf('promote') + 1] : undefined,
	) {
		if (!flag(OWNER_SAID))
			throw new Error(
				`promote puts a version live on markless.dev; run it only when the owner has said to deploy, with ${OWNER_SAID}`,
			);
		if (!version || version.startsWith('--'))
			throw new Error('promote needs the version id that upload printed');
		run(
			'npx',
			[...WRANGLER, 'versions', 'deploy', `${version}@100%`, '--name', WORKER, '--yes'],
			{ cwd: join(SITE, '.output') },
		);
		writeState({ live: version, promotedAt: new Date().toISOString() });
	},
};

/** Runs the site build without the heavy queue, printing and saving its output. */
function buildSite() {
	mkdirSync(STATE, { recursive: true });
	const file = join(STATE, 'build.log');
	const fd = openSync(file, 'w');
	return new Promise((done) => {
		// The watcher stops the build's process group when this process's pipe closes, so a killed run takes its build with it.
		const child = spawn(
			'sh',
			[
				'-c',
				'exec 3<&0; "$@" & B=$!; (cat <&3 >/dev/null; kill 0) >/dev/null 2>&1 & wait $B',
				'sh',
				'pnpm',
				'run',
				'build',
			],
			{
				cwd: SITE,
				env: {
					...process.env,
					NITRO_PRESET: 'cloudflare-module',
					NO_COLOR: '1',
					FORCE_COLOR: '0',
				},
				stdio: ['pipe', 'pipe', 'pipe'],
				detached: true,
			},
		);
		child.on('exit', () => child.stdin.end());
		const stop = () => {
			try {
				process.kill(-child.pid, 'SIGTERM');
			} catch {}
		};
		running.add(stop);
		const write = (chunk) => {
			writeSync(fd, chunk);
			writeSync(out, chunk);
		};
		child.stdout.on('data', write);
		child.stderr.on('data', write);
		child.on('close', (code, signal) => {
			const status = code ?? signal;
			running.delete(stop);
			closeSync(fd);
			done({ status, text: readFileSync(file, 'utf8') });
		});
	});
}

/** The first error line of a failed build's output and the site file it names, for the summary. */
function buildError(text) {
	const lines = text.split('\n');
	const at = lines.findIndex((line) => /\berror\b/i.test(line) && !/\b0 errors?\b/i.test(line));
	if (at < 0) return { line: lines.filter((line) => line.trim()).at(-1) ?? '' };
	const near = lines.slice(at, at + 12).join('\n');
	const page = near.match(
		/(?:website\/)?((?:pages|components|tooling|styles|public|content)\/[^\s:'"()?]+)/,
	)?.[1];
	return { page, line: lines[at].trim().slice(0, 400) };
}

// New ink drawings get their .light.svg/.dark.svg; runs before the trial pages go, since a drawing script may read one.
async function drawArt() {
	const dir = join(SITE, 'scripts/example-art');
	const scripts = readdirSync(dir).filter(
		(name) => name.endsWith('.ts') && !name.endsWith('kit.ts'),
	);
	const queue = [...scripts];
	const worker = async () => {
		for (let name = queue.shift(); name; name = queue.shift())
			await new Promise((done, fail) =>
				spawn('node', [join(dir, name)], { cwd: SITE, stdio: ['ignore', out, out] }).on(
					'exit',
					(code) => (code === 0 ? done() : fail(new Error(`${name} exited ${code}`))),
				),
			);
	};
	await Promise.all(Array.from({ length: 6 }, worker));
	say(`drew ${scripts.length} example-art scripts`);
}

/** Runs steps in order, timing each; stops at the first failure. */
async function runSteps(list) {
	const times = [];
	let failure;
	for (const [name, step] of list) {
		const started = performance.now();
		try {
			await step();
		} catch (error) {
			failure = { step: name, error };
		}
		const seconds = (performance.now() - started) / 1000;
		times.push([name, seconds]);
		say(`\n== ${name}: ${seconds.toFixed(1)} s${failure ? ' (failed)' : ''}\n`);
		if (failure) break;
	}
	const total = times.reduce((sum, [, s]) => sum + s, 0);
	say(
		times.map(([name, s]) => `${name.padEnd(14)} ${s.toFixed(1)} s`).join('\n') +
			`\n${'total'.padEnd(14)} ${total.toFixed(1)} s`,
	);
	if (failure) {
		const { step, error } = failure;
		say(
			`\nFAILED at ${step}${error.page ? `, page ${error.page}` : ''}: ${error.message}${error.line ? `\n${error.line}` : ''}`,
		);
	}
	return { failure, times, total };
}

const local = (name) => [name, steps[name]];

async function go() {
	const result = await runSteps(['snapshot', 'build', 'check'].map(local));
	if (result.failure) return result;
	if (!flag(OWNER_SAID)) {
		say(
			`\nThe local check passed. Deploying needs the owner's word; then run:\nnode ${SCRIPT} go ${OWNER_SAID}`,
		);
		return result;
	}
	const live = await runSteps([
		local('upload'),
		[
			'preview check',
			() =>
				runCheck({
					origin: readState().preview,
					out: join(STATE, 'check-preview'),
					site: SITE,
				}),
		],
		['promote', () => steps.promote(readState().uploaded)],
	]);
	say(`\nall steps ${(result.total + live.total).toFixed(1)} s`);
	return live;
}

/** Snapshot, build and check, then output/deploy-ready.json in the checkout and one line; never uploads. */
async function ready() {
	const logFile = join(STATE, 'ready.log');
	mkdirSync(STATE, { recursive: true });
	out = openSync(logFile, 'w');
	console.log = console.error = (...parts) => say(...parts);
	const startedAt = new Date().toISOString();
	const before = readState();
	const { failure, times, total } = await runSteps(['snapshot', 'build', 'check'].map(local));
	const state = readState();
	const skipped = !failure && before.checkedTree === state.snapshotTree && covered(before);
	const report = {
		time: startedAt,
		result: failure ? 'fail' : 'pass',
		snapshot: state.snapshot,
		snapshotTree: state.snapshotTree,
		base: state.base,
		checkoutHead: state.checkoutHead,
		reused: skipped,
		seconds: Math.round(total * 10) / 10,
		steps: Object.fromEntries(times.map(([name, s]) => [name, Math.round(s * 10) / 10])),
		...(failure && {
			failedStep: failure.step,
			page: failure.error.page ?? null,
			error: failure.error.line || failure.error.message,
		}),
		host: process.env.MARKLESS_DEPLOY_HOST ?? 'laptop',
		log: logFile,
	};
	const file = join(checkout(), 'output/deploy-ready.json');
	mkdirSync(dirname(file), { recursive: true });
	writeFileSync(file, JSON.stringify(report, null, '\t') + '\n');
	closeSync(out);
	out = 1;
	console.log = console.error = (...parts) => say(...parts);
	say(readyLine(report));
	return { failure };
}

const readyLine = (report) =>
	report.result === 'pass'
		? `ready PASS tree ${short(report.snapshotTree)} in ${report.seconds} s${report.reused ? ' (unchanged since the last passing run; build and check reused)' : ''} on ${report.host}`
		: `ready FAIL at ${report.failedStep}${report.page ? ` on ${report.page}` : ''}: ${report.error} (tree ${short(report.snapshotTree)}, ${report.seconds} s on ${report.host})`;

/** Snapshot here, build and check on a Mac mini in its own clone, and bring its result file back. */
async function readyOn(host) {
	const started = performance.now();
	try {
		return await shipAndCheck(host, started);
	} catch (error) {
		if (error.busy) throw error;
		const report = {
			time: new Date().toISOString(),
			result: 'fail',
			failedStep: `run on ${host}`,
			page: null,
			error: error.message,
			host,
			roundTripSeconds: Math.round((performance.now() - started) / 100) / 10,
		};
		const file = join(checkout(), 'output/deploy-ready.json');
		mkdirSync(dirname(file), { recursive: true });
		writeFileSync(file, JSON.stringify(report, null, '\t') + '\n');
		say(`ready FAIL at run on ${host}: ${error.message}`);
		return { failure: true };
	}
}

async function shipAndCheck(host, started) {
	const ssh = (command, opts) => run('ssh', ['-o', 'BatchMode=yes', host, command], opts);
	const snap = takeSnapshot();
	const origin = git(['remote', 'get-url', 'origin'], { cwd: snap.root }).replace(
		/^git@github\.com:/,
		'https://github.com/',
	);
	ssh(`test -d ${REMOTE_TREE}/.git || git clone --quiet ${origin} ${REMOTE_TREE}`);
	ssh(
		`cd ${REMOTE_TREE} && (git cat-file -e ${snap.base}^{commit} 2>/dev/null || git fetch --quiet origin main ${snap.base})`,
	);
	const pack = spawnSync('git', ['pack-objects', '--revs', '--thin', '--stdout', '-q'], {
		cwd: snap.root,
		input: `${snap.commit}\n^${snap.base}\n`,
		maxBuffer: 1 << 30,
	});
	if (pack.status !== 0) throw new Error(`git pack-objects exited ${pack.status}`);
	const sent = spawnSync(
		'ssh',
		[
			'-o',
			'BatchMode=yes',
			host,
			`cd ${REMOTE_TREE} && git index-pack --stdin --fix-thin >/dev/null && git update-ref refs/deploy/snapshot ${snap.commit}`,
		],
		{ input: pack.stdout, stdio: ['pipe', 'inherit', 'inherit'] },
	);
	if (sent.status !== 0) throw new Error(`sending the snapshot to ${host} failed`);
	const shipped = (performance.now() - started) / 1000;
	// -tt so a stopped laptop run hangs up the mini's run, whose handler then stops its browsers and preview.
	const remote = spawn(
		'ssh',
		[
			'-tt',
			'-q',
			'-o',
			'BatchMode=yes',
			host,
			`cd ${REMOTE_TREE} && { test ! -e .deploy/lock || ! kill -0 $(cat .deploy/lock) 2>/dev/null || { echo 'ready BUSY on ${host}' >&2; exit 3; }; } && git checkout --quiet --detach --force ${snap.commit} && MARKLESS_DEPLOY_TREE=$PWD MARKLESS_DEPLOY_HOST=${host} node website/scripts/deploy/deploy.mjs ready --commit ${snap.commit}${flag('--fresh') ? ' --fresh' : ''}`,
		],
		{ stdio: ['ignore', 'ignore', 'inherit'] },
	);
	stopRemote = () => remote.kill('SIGTERM');
	const code = await new Promise((done) => remote.on('close', done));
	stopRemote = undefined;
	if (code === 3)
		throw Object.assign(
			new Error(`${host} is already running a ready or deploy in ~/${REMOTE_TREE}`),
			{ busy: true },
		);
	const file = join(snap.root, 'output/deploy-ready.json');
	mkdirSync(dirname(file), { recursive: true });
	run('scp', [
		'-q',
		'-o',
		'BatchMode=yes',
		`${host}:${REMOTE_TREE}/output/deploy-ready.json`,
		file,
	]);
	const report = JSON.parse(readFileSync(file, 'utf8'));
	if (report.snapshotTree !== snap.tree)
		throw new Error(
			`${host} returned a result for tree ${short(report.snapshotTree)}, not ${short(snap.tree)}`,
		);
	Object.assign(report, {
		checkoutHead: snap.head,
		shipSeconds: Math.round(shipped * 10) / 10,
		roundTripSeconds: Math.round(((performance.now() - started) / 1000) * 10) / 10,
	});
	writeFileSync(file, JSON.stringify(report, null, '\t') + '\n');
	say(`${readyLine(report)}; round trip ${report.roundTripSeconds} s`);
	return { failure: report.result !== 'pass' };
}

let stopRemote;
for (const signal of ['SIGINT', 'SIGTERM', 'SIGHUP'])
	process.on(signal, async () => {
		stopRemote?.();
		await stopRunning();
		process.exit(130);
	});

const order = Object.keys(steps);
const asked = args.filter((arg) => order.includes(arg));
const command = args[0];
if (command !== 'go' && command !== 'ready' && asked.length === 0) {
	console.error(
		`usage: deploy.mjs go [${OWNER_SAID}] | ready [--on <host>] | <${order.join('|')}>... [--fresh] [--art] [--origin <url>] [--commit <sha>] [${OWNER_SAID}]`,
	);
	process.exit(2);
}
let outcome;
try {
	if (command === 'ready' && option('--on')) outcome = await readyOn(option('--on'));
	else {
		if (!(command === 'check' && option('--origin'))) lock();
		if (command === 'go') outcome = await go();
		else if (command === 'ready') outcome = await ready();
		else outcome = await runSteps(order.filter((name) => asked.includes(name)).map(local));
	}
} catch (error) {
	if (out !== 1) {
		closeSync(out);
		out = 1;
	}
	console.error(
		`${command === 'ready' ? 'ready ' : ''}${error.busy ? 'BUSY' : 'FAILED'}: ${error.message}`,
	);
	process.exit(error.busy ? 3 : 1);
}
process.exit(outcome.failure ? 1 : 0);
