import { execFile } from 'node:child_process';
import { existsSync } from 'node:fs';
import { mkdir, mkdtemp, readFile, realpath, rm, symlink, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { promisify } from 'node:util';
import { join, resolve } from 'pathe';
import { chromium, type Page } from '@playwright/test';
import { createServer } from 'vite';
import { afterAll, afterEach, expect, test } from 'vitest';
import { buildWarnings } from '../../../scripts/ci/build-warnings.mjs';
import { clientOutputDir, scanBrowserOutput } from '../../../scripts/ci/browser-output-scan.mjs';
import { launchBrowser } from '../../../scripts/test-utils/browser.ts';
import { startBuiltServer } from '../../../scripts/test-utils/built-server.ts';
import { CreateProgram, STARTER_CHOICES, STARTER_DEV_PORTS, type Starter } from '../src/index.ts';
import { createNodeRuntime } from '../src/node-runtime.ts';

const repoRoot = resolve(import.meta.dirname, '../../..');
const cleanups: Array<() => Promise<void> | void> = [];
const sharedCleanups: Array<() => Promise<void> | void> = [];
const execFileAsync = promisify(execFile);

afterEach(async () => {
	for (const cleanup of cleanups.splice(0).reverse()) await cleanup();
});

afterAll(async () => {
	for (const cleanup of sharedCleanups.splice(0).reverse()) await cleanup();
});

// Stands in for the install step: the scaffold's dependencies resolve to this checkout. The scaffold lists no nitro; the router brings it.
const linkedDependencies = [
	['@markless/compiler', join(repoRoot, 'packages/compiler')],
	['@markless/core', join(repoRoot, 'packages/core')],
	['@markless/router', join(repoRoot, 'packages/router')],
	['@types/node', join(repoRoot, 'node_modules/@types/node')],
	['typescript', join(repoRoot, 'node_modules/typescript')],
	['vite-plus', join(repoRoot, 'node_modules/vite-plus')],
	['vite', join(repoRoot, 'node_modules/vite')],
] as const;

const servedPages: Record<Starter, ReadonlyArray<readonly [path: string, text: string]>> = {
	minimal: [['/', '<body']],
	app: [['/', '<body']],
	'full-stack': [
		['/', '<body'],
		['/api/health', 'ok'],
	],
	docs: [
		['/', '<h1>Markless Router Docs</h1>'],
		['/docs', '<h1>Getting Started</h1>'],
		['/docs/getting-started', '<nav aria-label="Docs">'],
		[
			'/docs/getting-started',
			'<h1>Guide</h1><p>This catch-all MDX route renders its markdown inside a TSUI component.</p>',
		],
	],
};

async function scaffold(starter: Starter, printed: string[] = [], kept = cleanups): Promise<string> {
	// Nitro's dev worker fails to import its runner from a symlinked path, as macOS's tmpdir is.
	const root = await mkdtemp(join(await realpath(tmpdir()), `markless-starter-${starter}-`));
	kept.push(() => rm(root, { force: true, recursive: true }));
	const writable = { write: (chunk: string) => void printed.push(chunk) };
	await new CreateProgram().run(
		['app', '--starter', starter, '--no-install', '--no-git'],
		createNodeRuntime({
			cwd: root,
			env: { npm_config_user_agent: 'pnpm/10.33.2' },
			isTTY: false,
			stdout: writable,
			stderr: writable,
		}),
	);
	const appRoot = join(root, 'app');
	for (const [name, target] of linkedDependencies) {
		const link = join(appRoot, 'node_modules', name);
		await mkdir(resolve(link, '..'), { recursive: true });
		await symlink(target, link, 'dir');
		const manifest = JSON.parse(await readFile(join(target, 'package.json'), 'utf8')) as {
			bin?: Record<string, string>;
		};
		for (const [bin, file] of Object.entries(manifest.bin ?? {})) {
			await mkdir(join(appRoot, 'node_modules/.bin'), { recursive: true });
			await symlink(join(target, file), join(appRoot, 'node_modules/.bin', bin));
		}
	}
	return appRoot;
}

function startDevServer(appRoot: string) {
	return createServer({
		root: appRoot,
		configFile: join(appRoot, 'vite.config.ts'),
		logLevel: 'silent',
		server: { watch: null },
	});
}

// The scaffold's own `check` script: format and lint under its vite config, then the .tsui-aware type check.
async function check(appRoot: string): Promise<string> {
	const bins = `${join(appRoot, 'node_modules/.bin')}:${join(repoRoot, 'node_modules/.bin')}`;
	const result = await execFileAsync(join(repoRoot, 'node_modules/.bin/vp'), ['run', 'check'], {
		cwd: appRoot,
		// The type checker is a Go program: over an app this small, collecting garbage less often costs little memory.
		env: { ...process.env, GOGC: '400', NO_COLOR: '1', PATH: `${bins}:${process.env.PATH}` },
	}).catch((error: { stdout?: string; stderr?: string }) => {
		throw new Error(`vp run check failed:\n${error.stdout ?? ''}${error.stderr ?? ''}`);
	});
	return result.stdout + result.stderr;
}

// The scaffold's own `build` script; returns the warning lines it printed.
async function build(appRoot: string): Promise<string[]> {
	const bin = join(repoRoot, 'node_modules/.bin');
	const result = await execFileAsync(join(bin, 'vp'), ['run', 'build'], {
		cwd: appRoot,
		env: { ...process.env, NO_COLOR: '1', PATH: `${bin}:${process.env.PATH}` },
		maxBuffer: 64 * 1024 * 1024,
	}).catch((error: { stdout?: string; stderr?: string }) => {
		throw new Error(`vp run build failed:\n${error.stdout ?? ''}${error.stderr ?? ''}`);
	});
	return buildWarnings(result.stderr);
}

test('the starter list this build covers is the list the CLI offers', () => {
	expect(STARTER_CHOICES.map((choice) => choice.value).toSorted()).toEqual(
		Object.keys(servedPages).toSorted(),
	);
});

test.each(STARTER_CHOICES.map((choice) => choice.value))(
	'the next steps for a %s starter print the port its dev server resolves to, and once closed it leaves nothing writing into its app',
	async (starter) => {
		const printed: string[] = [];
		const appRoot = await scaffold(starter, printed);
		const { PORT: _port, ...env } = process.env;
		const savedEnv = process.env;
		process.env = env;
		cleanups.push(() => {
			process.env = savedEnv;
		});
		const server = await startDevServer(appRoot);
		cleanups.push(() => server.close());
		expect(server.config.server.port).toBe(STARTER_DEV_PORTS[starter]);
		expect(printed.join('')).toContain(`http://localhost:${server.config.server.port}\n`);

		if (starter !== 'minimal') return;
		// Nitro starts its dev worker while the config resolves; only closing the server stops it.
		await server.close();
		const nitroDir = join(appRoot, 'node_modules/.nitro');
		await rm(nitroDir, { force: true, recursive: true });
		await new Promise((done) => setTimeout(done, 500));
		expect(existsSync(nitroDir)).toBe(false);
	},
	60_000,
);

test.each(STARTER_CHOICES.map((choice) => choice.value))(
	'a freshly scaffolded %s starter builds with its own vite config and serves its pages',
	async (starter) => {
		const appRoot = await scaffold(starter);
		await check(appRoot);
		expect(await build(appRoot)).toEqual([]);
		expect(scanBrowserOutput(clientOutputDir(appRoot), appRoot)).toEqual([]);
		expect(existsSync(join(appRoot, 'markless-router-env.d.ts'))).toBe(false);

		const server = await startBuiltServer(join(appRoot, '.output/server/index.mjs'), {
			cwd: appRoot,
		});
		cleanups.push(() => server.close());
		const { origin } = server;
		for (const [path, text] of servedPages[starter]) {
			const response = await fetch(new URL(path, origin));
			expect(response.status, path).toBe(200);
			const html = await response.text();
			expect(html, path).toContain(text);
			if (response.headers.get('content-type')?.startsWith('text/html')) {
				expect(html, path).toContain('<title>app</title>');
			}
		}
	},
	180_000,
);

// The scaffold's own `test` script, from its one vite.config.ts.
async function runTests(appRoot: string): Promise<string> {
	const bin = join(repoRoot, 'node_modules/.bin');
	const result = await execFileAsync(join(bin, 'vp'), ['run', 'test', '--run'], {
		cwd: appRoot,
		env: { ...process.env, NO_COLOR: '1', PATH: `${bin}:${process.env.PATH}` },
	}).catch((error: { stdout?: string; stderr?: string }) => {
		throw new Error(`vp run test failed:\n${error.stdout ?? ''}${error.stderr ?? ''}`);
	});
	return result.stdout + result.stderr;
}

test("a freshly scaffolded full-stack starter's test script calls its api handler with no server", async () => {
	const appRoot = await scaffold('full-stack');
	const output = await runTests(appRoot);
	expect(output).toMatch(/Tests\s+1 passed/);
	expect(existsSync(join(appRoot, 'node_modules/.nitro'))).toBe(false);
}, 60_000);

// A dev server on a port the OS picks; the scaffold's dependencies are links into this checkout, so it may serve from there.
async function listenDev(appRoot: string): Promise<string> {
	const server = await createServer({
		root: appRoot,
		configFile: join(appRoot, 'vite.config.ts'),
		logLevel: 'silent',
		// Unwatched: macOS reports the scaffold's own writes late, and one for vite.config.ts restarts the server under the page.
		server: { port: 0, watch: null, fs: { allow: [appRoot, repoRoot] } },
	});
	cleanups.push(() => server.close());
	await server.listen();
	return server.resolvedUrls!.local[0]!.replace(/\/$/, '');
}

// Every console message and browser warning the page produces, as "type: text".
function consoleOf(page: Page): string[] {
	const messages: string[] = [];
	page.on('console', (message) => messages.push(`${message.type()}: ${message.text()}`));
	page.on('pageerror', (error) => messages.push(`pageerror: ${String(error)}`));
	return messages;
}

async function sweepPointer(page: Page): Promise<void> {
	for (let y = 5; y < 600; y += 60) for (let x = 5; x < 800; x += 40) await page.mouse.move(x, y);
	await page.mouse.move(0, 0);
}

test('an idle full-stack starter page in dev prints its load line and nothing else, through a pointer sweep', async () => {
	const appRoot = await scaffold('full-stack');
	const origin = await listenDev(appRoot);
	const browser = await launchBrowser(chromium);
	cleanups.push(() => browser.close());
	const page = await browser.newPage({ viewport: { width: 800, height: 600 } });
	const messages = consoleOf(page);
	await page.goto(origin + '/');
	await page.waitForTimeout(10_000);
	await sweepPointer(page);
	await page.waitForTimeout(1_000);
	// Vite's own client announces its socket at debug level; that is Vite's line, not Markless's.
	const shown = messages.filter((line) => !line.startsWith('debug: [vite] '));
	expect(shown).toHaveLength(1);
	expect(shown[0]).toMatch(
		/^log: markless: page loaded · \d+\.\d KB executed at load \(inline only\)$/,
	);
}, 90_000);

const linkedPage = (name: string, color: string) => `import { Link } from '@markless/router';

export default function Page() @{
	<main class="${name}">
		<h1 data-title>${name}</h1>
		<Link href="/">Home</Link>
		<style>
			.${name} h1 { color: ${color}; }
		</style>
	</main>
}
`;

const typedPage = (total: string, shown: string) => `import { state } from '@markless/core';
import Badge from '../components/Badge.tsui';

export default function Home() @{
	let visits = state(0);

	<main>
		<Badge label="Visits" total=${total} />
		<button onClick={() => visits++}>Count {${shown}}</button>
	</main>
}
`;

const typedEndpoint = (total: string) =>
	`const total: number = ${total};\n\nexport default () => Response.json({ total });\n`;

// One minimal app serves the alias, type error and hovered link tests: checked with type errors, checked again once fixed, built once.
async function editMinimalApp() {
	const appRoot = await scaffold('minimal', [], sharedCleanups);
	const write = async (file: string, text: string) => {
		await mkdir(resolve(appRoot, file, '..'), { recursive: true });
		await writeFile(join(appRoot, file), text);
	};
	const edit = async (file: string, from: string, to: string) => {
		const text = await readFile(join(appRoot, file), 'utf8');
		expect(text).toContain(from);
		await write(file, text.replace(from, to));
	};
	await edit('tsconfig.json', '"compilerOptions": {', '"compilerOptions": {\n\t\t"paths": { "~/*": ["./*"] },');
	await edit('vite.config.ts', 'plugins:', 'resolve: { tsconfigPaths: true },\n\tplugins:');
	await write(
		'components/Note.tsui',
		'export default function Note() @{\n\t<p>reached by its alias</p>\n}\n',
	);
	await write(
		'pages/note.tsui',
		"import Note from '~/components/Note.tsui';\n\nexport default function NotePage() @{\n\t<main>\n\t\t<Note />\n\t</main>\n}\n",
	);
	await write(
		'components/Badge.tsui',
		`export default function Badge(props: { label: string; total: number }) @{
	<span>
		{props.label}: {props.total}
	</span>
}
`,
	);
	await write('api/total.get.ts', typedEndpoint("'many'"));
	await write('pages/index.tsui', typedPage('"many"', 'visit'));
	const failure = await check(appRoot).then(
		() => '',
		(error: Error) => error.message,
	);
	await write('api/total.get.ts', typedEndpoint('3'));
	await write('pages/index.tsui', typedPage('{3}', 'visits'));
	await check(appRoot);

	await write(
		'pages/index.tsui',
		`import { Link } from '@markless/router';

export default function Home() @{
	<main>
		<h1>Home</h1>
		<nav>
			<Link href="/queue">Queue</Link>
			<Link href="/about">About</Link>
		</nav>
	</main>
}
`,
	);
	await write('pages/queue.tsui', linkedPage('queue', 'rgb(102, 51, 153)'));
	await write('pages/about.tsui', linkedPage('about', 'rgb(0, 128, 128)'));
	const warnings = await build(appRoot);
	const server = await startBuiltServer(join(appRoot, '.output/server/index.mjs'), { cwd: appRoot });
	sharedCleanups.push(() => server.close());
	return { appRoot, failure, warnings, origin: server.origin };
}

let editedApp: ReturnType<typeof editMinimalApp> | undefined;
const editedMinimalApp = () => (editedApp ??= editMinimalApp());

test('a type error in a .tsui, or in a .ts nothing imports, fails the scaffold check at its file, line and column, and passes once fixed', async () => {
	const { failure } = await editedMinimalApp();
	expect(failure).toContain(
		"pages/index.tsui(8,25): error TS2322: Type 'string' is not assignable to type 'number'.",
	);
	expect(failure).toContain("pages/index.tsui(9,43): error TS2552: Cannot find name 'visit'.");
	expect(failure).toContain(
		"api/total.get.ts(1,7): error TS2322: Type 'string' is not assignable to type 'number'.",
	);
}, 180_000);

test('a path alias in the tsconfig of a new app reaches a component from a page', async () => {
	const { warnings, origin } = await editedMinimalApp();
	expect(warnings).toEqual([]);
	expect(await (await fetch(new URL('/note', origin))).text()).toContain('reached by its alias');
}, 180_000);

// Hovers each link long enough to count as intent, moves off, and waits past the browser's few seconds for an unused preload.
async function hoverLinksAndWait(page: Page): Promise<string[]> {
	for (const href of ['/queue', '/about']) {
		await page.hover(`a[href="${href}"]`);
		await page.waitForTimeout(400);
		await page.mouse.move(0, 0);
	}
	await page.waitForTimeout(4_000);
	return page.evaluate(() =>
		[...document.head.querySelectorAll<HTMLLinkElement>('link[rel="preload"][as="style"]')].map(
			(link) => link.href,
		),
	);
}

test("a page's hovered links leave no other page's stylesheet preloaded, in dev and in a build", async () => {
	const { appRoot, warnings, origin } = await editedMinimalApp();
	const browser = await launchBrowser(chromium);
	cleanups.push(() => browser.close());
	const unusedPreload = (line: string) => line.includes('was preloaded using link preload');

	const dev = await browser.newPage({ viewport: { width: 800, height: 600 } });
	const devConsole = consoleOf(dev);
	await dev.goto((await listenDev(appRoot)) + '/');
	expect(await hoverLinksAndWait(dev)).toEqual([]);
	// The hint is still given, as a prefetch the browser does not expect the page to use.
	expect(
		await dev.evaluate(() =>
			[...document.head.querySelectorAll<HTMLLinkElement>('link[rel="prefetch"]')].map(
				(link) => new URL(link.href).pathname,
			),
		),
	).toEqual(
		expect.arrayContaining([
			expect.stringContaining('queue.tsui.css'),
			expect.stringContaining('about.tsui.css'),
		]),
	);
	await dev.click('a[href="/queue"]');
	await dev.waitForURL('**/queue');
	await dev.locator('[data-title]').waitFor();
	await expect
		.poll(() => dev.locator('[data-title]').evaluate((h1) => getComputedStyle(h1).color))
		.toBe('rgb(102, 51, 153)');
	expect(devConsole.filter(unusedPreload)).toEqual([]);

	expect(warnings).toEqual([]);
	const built = await browser.newPage({ viewport: { width: 800, height: 600 } });
	const builtConsole = consoleOf(built);
	await built.goto(origin + '/');
	expect(await hoverLinksAndWait(built)).toEqual([]);
	await built.click('a[href="/about"]');
	await built.waitForURL('**/about');
	await built.locator('[data-title]').waitFor();
	await expect
		.poll(() => built.locator('[data-title]').evaluate((h1) => getComputedStyle(h1).color))
		.toBe('rgb(0, 128, 128)');
	expect(builtConsole.filter(unusedPreload)).toEqual([]);
}, 180_000);
