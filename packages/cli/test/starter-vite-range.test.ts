import { spawn } from 'node:child_process';
import { existsSync } from 'node:fs';
import { mkdir, mkdtemp, readFile, realpath, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { chromium, expect as expectOnPage, type Browser } from '@playwright/test';
import { join } from 'pathe';
import { afterAll, beforeAll, expect, test } from 'vitest';
import bundler from '../../bundler/package.json' with { type: 'json' };
import { startBuiltServer } from '../../../scripts/test-utils/built-server.ts';
import { servePackedRegistry } from './support/packed-registry.ts';
import { pack, repoRoot, run, STEP_TIMEOUT_MS, succeed, visitorEnv } from './support/packed-visitor.ts';

// A starter made from the packed packages, on plain Vite instead of Vite+, at both ends of the Vite range Markless asks for.
const enabled = process.env.MARKLESS_VITE_RANGE === '1';
const RANGE = bundler.peerDependencies.vite;
const LOWEST = RANGE.slice(1);

const FILES = {
	'vite.config.ts': [
		"import { markless } from '@markless/core/vite';",
		"import { router } from '@markless/router/vite';",
		"import { defineConfig } from 'vite';",
		'',
		'export default defineConfig({ plugins: [markless(), router()] });',
	],
	'lib/form.ts': ['export const start = (n: number) => `started ${n}`;', 'export const other = 1;'],
	'lib/late.css': ['.late { color: rgb(1, 2, 3); }'],
	'lib/styled.ts': ["import './late.css';", "export const styled = 'styled';"],
	'pages/lazy.tsui': [
		"import { state } from '@markless/core';",
		'',
		'export default function Lazy() @{',
		"\tlet count = state(0);\n\tlet chained = state('none');\n\tlet awaited = state('none');\n\tlet styled = state('none');",
		'\t<main>',
		'\t\t<button id="count" onClick={() => count++}>count</button>',
		// The two ways to use what an import() brings: Vite 8.4.6 broke the first alone.
		"\t\t<button id=\"chained\" onClick={() => import('../lib/form.ts').then((m) => m.start(1)).then((said) => { chained = said; })}>chained</button>",
		"\t\t<button id=\"awaited\" onClick={async () => { awaited = (await import('../lib/form.ts')).start(2); }}>awaited</button>",
		"\t\t<button id=\"styled\" onClick={async () => { styled = (await import('../lib/styled.ts')).styled; }}>styled</button>",
		'\t\t<output id="count-out">{count}</output>',
		'\t\t<output id="chained-out">{chained}</output>',
		'\t\t<output id="awaited-out">{awaited}</output>',
		'\t\t<output id="styled-out" class="late">{styled}</output>',
		'\t</main>',
		'}',
	],
};

let root = '';
let version = '';
let registry: Awaited<ReturnType<typeof servePackedRegistry>> | undefined;
let browser: Browser | undefined;

beforeAll(async () => {
	if (!enabled) return;
	root = await mkdtemp(join(await realpath(tmpdir()), 'markless-vite-range-'));
	await succeed('pnpm build', run('pnpm', ['build'], repoRoot, process.env));
	const destination = join(root, 'packed');
	await mkdir(destination);
	const packed = await pack(destination);
	version = packed.find((entry) => entry.name === 'create-markless')!.version;
	registry = await servePackedRegistry(packed);
	browser = await chromium.launch();
}, 900_000);

afterAll(async () => {
	await browser?.close();
	await registry?.close();
	if (root) await rm(root, { force: true, recursive: true });
}, 300_000);

async function starterOn(folder: string, vite: string, env: NodeJS.ProcessEnv, installOptions: readonly string[] = []): Promise<string> {
	const home = join(root, folder);
	await mkdir(home);
	const options = ['--yes', '--no-install', '--no-git', '--agents', 'none'];
	await succeed('create', run('npm', ['create', `markless@${version}`, 'app', '--', ...options], home, env));
	const app = join(home, 'app');
	const manifest = JSON.parse(await readFile(join(app, 'package.json'), 'utf8'));
	delete manifest.dependencies['vite-plus'];
	delete manifest.devDependencies['@markless/oxc'];
	delete manifest.overrides;
	manifest.devDependencies.vite = vite;
	await writeFile(join(app, 'package.json'), JSON.stringify(manifest, null, '\t'));
	await mkdir(join(app, 'lib'), { recursive: true });
	for (const [file, lines] of Object.entries(FILES)) await writeFile(join(app, file), `${lines.join('\n')}\n`);
	// npm refuses the install when a package's peer range leaves this Vite out.
	await succeed('npm install', run('npm', ['install', '--no-audit', '--no-fund', ...installOptions], app, env));
	return app;
}

async function press(origin: string): Promise<void> {
	const page = await browser!.newPage();
	const errors: string[] = [];
	page.on('pageerror', (error) => errors.push(String(error)));
	try {
		await page.goto(`${origin}/lazy`);
		await page.locator('#count').click();
		await expectOnPage(page.locator('#count-out')).toHaveText('1');
		for (const [id, said] of [['chained', 'started 1'], ['awaited', 'started 2'], ['styled', 'styled']] as const) {
			await page.locator(`#${id}`).click();
			await expectOnPage(page.locator(`#${id}-out`)).toHaveText(said, { timeout: 15_000 });
		}
		await expectOnPage(page.locator('#styled-out')).toHaveCSS('color', 'rgb(1, 2, 3)');
		expect(errors).toEqual([]);
	} finally {
		await page.close();
	}
}

async function withDevServer(app: string, env: NodeJS.ProcessEnv, use: (origin: string) => Promise<void>): Promise<string> {
	const server = spawn(process.execPath, ['node_modules/vite/bin/vite.js', '--host', '127.0.0.1', '--port', '0'], { cwd: app, env });
	let output = '';
	const exited = new Promise<void>((done) => server.once('exit', () => done()));
	try {
		const origin = await new Promise<string>((done, fail) => {
			const read = (chunk: Buffer) => {
				output += chunk;
				const url = /http:\/\/127\.0\.0\.1:\d+/.exec(output);
				if (url) done(url[0]);
			};
			server.stdout.on('data', read);
			server.stderr.on('data', read);
			void exited.then(() => fail(new Error(`the dev server stopped\n${output}`)));
		});
		await use(origin);
	} finally {
		server.kill();
		await exited;
	}
	return output;
}

test.skipIf(!enabled).concurrent.each([LOWEST, RANGE])(
	'a starter on vite@%s installs, builds, and its lazy imports and lazy CSS work served and in dev',
	async (vite) => {
		const env = visitorEnv(registry!.url, root);
		const app = await starterOn(vite === LOWEST ? 'lowest' : 'newest', vite, env);
		const installed = JSON.parse(await readFile(join(app, 'node_modules/vite/package.json'), 'utf8')).version;
		console.log(`vite@${vite} installed Vite ${installed}`);
		if (vite === LOWEST) expect(installed).toBe(LOWEST);
		// The newest Vite and the bundler share one Rolldown, a download of about 20 MB.
		else expect(existsSync(join(app, 'node_modules/vite/node_modules/rolldown'))).toBe(false);

		await succeed('build', run('npx', ['vite', 'build'], app, env));
		const server = await startBuiltServer(join(app, '.output/server/index.mjs'), { cwd: app, env });
		try {
			await press(server.origin);
		} finally {
			await server.close();
		}
		await withDevServer(app, env, press);
	},
	STEP_TIMEOUT_MS * 2,
);

// `vite build` builds the client in a process of its own, which reads the config a second time.
test.skipIf(!enabled)(
	'a starter on an older Vite is told so once, in a build and in dev',
	async () => {
		const env = visitorEnv(registry!.url, root);
		const older = '8.3.8';
		const app = await starterOn('older', older, env, ['--legacy-peer-deps']);
		const told = `needs Vite ${LOWEST} or newer, below 9. This app has ${older}. Run \`npm install -D vite@${RANGE}\`.`;
		const build = await run('npx', ['vite', 'build'], app, env);
		expect(build.output.split(told).length - 1, build.output).toBe(1);
		const dev = await withDevServer(app, env, async (origin) => void (await fetch(origin)));
		expect(dev.split(told).length - 1, dev).toBe(1);
	},
	STEP_TIMEOUT_MS,
);
