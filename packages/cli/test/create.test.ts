import { execFile } from 'node:child_process';
import { createHash } from 'node:crypto';
import {
	access,
	lstat,
	mkdir,
	mkdtemp,
	readFile,
	readdir,
	rename,
	rm,
	rmdir,
	stat,
	writeFile,
} from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { promisify } from 'node:util';
import { dirname, join } from 'pathe';
import { afterEach, expect, test, vi } from 'vitest';

const detectAgenticEnvironment = vi.hoisted(() =>
	vi.fn(() => ({ isAgentic: false, id: null, name: null, type: null })),
);
vi.mock('am-i-vibing', () => ({ detectAgenticEnvironment }));
import {
	CreateProgram,
	EDITOR_CHOICES,
	PROJECT_FORMAT_CHOICES,
	STARTER_CHOICES,
	detectEditor,
	detectEnclosingWorkspace,
	installDependencies,
	planInstall,
	type EnclosingWorkspace,
	type ManagerFlavor,
	type PackageManager,
	type ProgramRuntime,
} from '../src/index.ts';

type SpawnCall = { readonly command: string; readonly args: string[]; readonly cwd: string };

const cleanupRoots: string[] = [];
const execFileAsync = promisify(execFile);

afterEach(async () => {
	await Promise.all(
		cleanupRoots.splice(0).map((root) => rm(root, { force: true, recursive: true })),
	);
});

const makeWorkspace = async () => {
	const root = await mkdtemp(join(tmpdir(), 'markless-router-cli-'));
	cleanupRoots.push(root);
	return root;
};

// Installs, the build and generated types, local secrets Vite reads, and macOS folder metadata.
const GITIGNORE = 'node_modules/\n.output/\n.env\n.DS_Store\n';

const exists = async (path: string) =>
	stat(path)
		.then(() => true)
		.catch(() => false);

test('keeps supported project choices and package shape visible', async () => {
	expect(PROJECT_FORMAT_CHOICES.map((choice) => choice.value)).toEqual(['node', 'bun']);
	expect(PROJECT_FORMAT_CHOICES.map((choice) => choice.label)).toEqual(['Node', 'Bun']);
	expect(STARTER_CHOICES.map(({ label, value }) => ({ label, value }))).toEqual([
		{ label: 'Learn Markless', value: 'minimal' },
		{ label: 'Build an app', value: 'app' },
		{ label: 'Write docs', value: 'docs' },
		{ label: 'Full-stack app', value: 'full-stack' },
	]);
	expect(STARTER_CHOICES.find((choice) => choice.value === 'docs')?.hint).toBe(
		'An MDX docs site with a layout and sidebar components.',
	);

	const packageJson = JSON.parse(
		await readFile(new URL('../package.json', import.meta.url), 'utf-8'),
	) as {
		bin?: Record<string, string>;
		dependencies?: Record<string, string>;
		files: string[];
		name: string;
	};

	expect(packageJson).toMatchObject({
		name: 'create-markless',
	});
	expect(packageJson.bin).toEqual({
		'create-markless': './src/node.ts',
	});
	expect(packageJson.dependencies).toMatchObject({
		'@clack/prompts': expect.any(String),
	});
	expect(packageJson.files).toContain('templates');
	await expect(readFile(new URL('../src/node.ts', import.meta.url), 'utf-8')).resolves.toMatch(
		/^#!\/usr\/bin\/env node/,
	);
	await expect(access(new URL('../src/cli.ts', import.meta.url))).rejects.toThrow();

	const viteConfig = await readFile(new URL('../../../vite.config.ts', import.meta.url), 'utf-8');
	// Per-package pack config (release restructure): the cli package builds its
	// own dist with an index entry; the old root-level 'cli/index' entry is gone.
	expect(viteConfig).toMatch(/packageName: 'cli'[\s\S]*?index: '\.\/src\/index\.ts'/);
	expect(viteConfig).not.toContain("'cli/cli'");
});

test('keeps CLI templates external and uses shared path and URL helpers', async () => {
	const source = await readFile(new URL('../src/index.ts', import.meta.url), 'utf-8');

	expect(source).toContain("from 'pathe'");
	expect(source).toContain("from 'ufo'");
	expect(source).not.toMatch(/from 'node:(child_process|fs|fs\/promises|path|process|url)'/);
	expect(source).not.toMatch(/\bprocess\./);
	expect(source).not.toContain('spawnSync');
	expect(source).not.toContain('function docsHomePage');
	expect(source).not.toContain('function tsconfig');
	expect(source).not.toContain('function packageManifest');
	expect(source).not.toContain('plugins: [markless(), router()]');
});

test('node executable delegates to the testable host adapter outside the reusable program', async () => {
	const nodeAdapter = await readFile(new URL('../src/node.ts', import.meta.url), 'utf-8');
	const nodeRuntime = await readFile(new URL('../src/node-runtime.ts', import.meta.url), 'utf-8');
	const programSource = await readFile(new URL('../src/index.ts', import.meta.url), 'utf-8');

	expect(nodeAdapter).toContain('process.argv.slice(2)');
	expect(nodeAdapter).toContain('new CreateProgram().run');
	expect(nodeAdapter).toContain("from './node-runtime.ts'");
	expect(nodeRuntime).toContain("from '@clack/prompts'");
	expect(nodeRuntime).toContain("from 'node:child_process'");
	expect(nodeRuntime).toContain("from 'node:fs/promises'");
	expect(nodeRuntime).not.toContain("from 'node:readline");
	expect(programSource).not.toMatch(
		/from 'node:(child_process|fs|fs\/promises|path|process|url)'/,
	);
	expect(programSource).not.toMatch(/\bprocess\./);
});

test('--yes selects deterministic minimal Node defaults', async () => {
	const root = await makeWorkspace();

	const program = new CreateProgram();
	const input = program.validate(['my-app', '--yes'], runtime(root));
	const options = await program.interact(input, runtime(root));

	expect(options).toMatchObject({
		format: 'node',
		git: true,
		install: true,
		packageManager: 'pnpm',
		starter: 'minimal',
		target: 'my-app',
	});
});

test('prompts interactively when a TTY run has no target', async () => {
	const root = await makeWorkspace();
	const events: string[] = [];
	const program = new CreateProgram();

	await program.run(
		[],
		runtime(root, {
			isTTY: true,
			prompts: {
				intro(message) {
					events.push(`intro:${message}`);
				},
				async select({ message, options, initialValue }) {
					events.push(
						`select:${message}:${initialValue}:${options
							.map((option) => `${option.label}|${option.hint}`)
							.join(',')}`,
					);
					if (message === 'What are you building today?') return 'docs';
					if (message === 'Where should it run?') return 'node';
					if (message === 'Which editor do you use?') return 'zed';
					if (message === 'Install dependencies now?') return 'no';
					if (message === 'Initialize git?') return 'no';
					if (message === 'Ready to create?') return 'create';
					throw new Error(`Unexpected select prompt: ${message}`);
				},
				async multiselect() {
					throw new Error('No agents should be found in this test.');
				},
				async text({ initialValue, message, placeholder, validate }) {
					events.push(`text:${message}:${initialValue}:${placeholder}`);
					expect(validate?.('')).toBe('Project name cannot be empty.');
					return 'interactive-docs';
				},
				note(message, title) {
					events.push(`note:${title}:${message}`);
				},
				outro(message) {
					events.push(`outro:${message}`);
				},
				cancel(message) {
					events.push(`cancel:${message}`);
				},
			},
		}),
	);

	expect(events[0]).toBe('intro:Welcome to Markless');
	expect(events).toContain(
		"note:Let's build you an app.:Choose a starting point, and Markless will set up the routes, scripts, and defaults.",
	);
	expect(events).toContain(
		'select:What are you building today?:minimal:Learn Markless|A small TSRX counter app. Best first project.,Build an app|A routed app with document.tsrx plus 404 and 500 pages.,Write docs|An MDX docs site with a layout and sidebar components.,Full-stack app|App routes plus api/ and middleware/ files.',
	);
	expect(events).toContain('text:What should we call it?:my-markless-app:my-markless-app');
	expect(events).toContain(
		'select:Where should it run?:node:Node|Creates a package.json project for pnpm, npm, or yarn.,Bun|Creates a package.json project tuned for Bun.',
	);
	expect(events).toContain(
		'select:Which editor do you use?:vscode:VS Code|Also Cursor and Windsurf.,Zed|,Other|Writes no editor settings.',
	);
	const selects = events.filter((event) => event.startsWith('select:'));
	expect(selects.findIndex((event) => event.startsWith('select:Which editor do you use?:'))).toBe(
		selects.findIndex((event) => event.startsWith('select:Where should it run?:')) + 1,
	);
	expect(
		selects.findIndex((event) => event.startsWith('select:Install dependencies now?:')),
	).toBe(selects.findIndex((event) => event.startsWith('select:Which editor do you use?:')) + 1);
	expect(events).toContain(
		'select:Install dependencies now?:yes:Yes|Runs pnpm install after files are created.,No|Leaves dependencies for you to install later.',
	);
	expect(events).toContain(
		'select:Initialize git?:yes:Yes|Runs git init in the app directory.,No|Leaves version control untouched.',
	);
	expect(events).toContain(
		'note:Ready to create?:App:      interactive-docs\nStarter:  Write docs\nRuntime:  Node\nInstall:  No\nGit:      No\nEditor:   Zed',
	);
	expect(events).toContain('select:Ready to create?:create:Create app|,Cancel|');
	expect(events).toContain(
		'note:Created interactive-docs:Next steps:\n  cd interactive-docs\n  pnpm run dev\n\nThen open:\n  http://localhost:3000',
	);
	expect(events).toContain('outro:Markless app ready.');
	await expect(exists(join(root, 'interactive-docs/pages/index.mdx'))).resolves.toBe(true);
	await expect(exists(join(root, 'interactive-docs/document.tsrx'))).resolves.toBe(true);
	await expect(exists(join(root, 'interactive-docs/.zed/settings.json'))).resolves.toBe(true);
	await expect(exists(join(root, 'interactive-docs/.vscode'))).resolves.toBe(false);
});

test('preselects the editor whose terminal runs the CLI, and VS Code otherwise', () => {
	expect(EDITOR_CHOICES.map(({ value, label, hint }) => ({ value, label, hint }))).toEqual([
		{ value: 'vscode', label: 'VS Code', hint: 'Also Cursor and Windsurf.' },
		{ value: 'zed', label: 'Zed', hint: '' },
		{ value: 'none', label: 'Other', hint: 'Writes no editor settings.' },
	]);
	expect(detectEditor({ TERM_PROGRAM: 'vscode' })).toBe('vscode');
	expect(detectEditor({ TERM_PROGRAM: 'zed', ZED_TERM: 'true' })).toBe('zed');
	expect(detectEditor({ ZED_TERM: 'true' })).toBe('zed');
	expect(detectEditor({ TERM_PROGRAM: 'zed' })).toBe('zed');
	expect(detectEditor({ TERM_PROGRAM: 'iTerm.app' })).toBe('vscode');
	expect(detectEditor({})).toBe('vscode');
});

test('offers the detected editor as the initial interactive answer', async () => {
	const root = await makeWorkspace();
	let initialEditor: string | undefined;
	const program = new CreateProgram();
	const tty = runtime(root, {
		env: { npm_config_user_agent: 'pnpm/10.33.2', TERM_PROGRAM: 'zed', ZED_TERM: 'true' },
		isTTY: true,
		prompts: {
			intro() {},
			note() {},
			outro() {},
			cancel() {},
			async multiselect() {
				return [];
			},
			async text() {
				return 'editor-app';
			},
			async select({ message, initialValue }) {
				if (message === 'Which editor do you use?') initialEditor = initialValue;
				return initialValue;
			},
		},
	});

	const options = await program.interact(program.validate([], tty), tty);

	expect(initialEditor).toBe('zed');
	expect(options.editor).toBe('zed');
});

test('--yes writes the settings of the editor detected from the environment', async () => {
	const cases = [
		{ env: { TERM_PROGRAM: 'vscode' }, editor: 'vscode' },
		{ env: { TERM_PROGRAM: 'zed', ZED_TERM: 'true' }, editor: 'zed' },
		{ env: {}, editor: 'vscode' },
	] as const;
	for (const { env, editor } of cases) {
		const root = await makeWorkspace();
		const host = runtime(root, { env: { npm_config_user_agent: 'pnpm/10.33.2', ...env } });
		const program = new CreateProgram();
		const options = await program.interact(program.validate(['my-app', '--yes'], host), host);

		expect(options.editor).toBe(editor);
		await program.execute({ ...options, install: false, git: false }, host);
		await expect(exists(join(root, 'my-app/.vscode'))).resolves.toBe(editor === 'vscode');
		await expect(exists(join(root, 'my-app/.zed'))).resolves.toBe(editor === 'zed');
	}
});

test('an --editor that npm create kept as its own setting still picks the editor', async () => {
	const cases = [
		{ env: { npm_config_user_agent: 'npm/12.0.1', npm_config_editor: 'zed' }, editor: 'zed' },
		{ env: { npm_config_user_agent: 'npm/12.0.1', npm_config_editor: 'none' }, editor: 'none' },
		{
			env: { npm_config_user_agent: 'npm/12.0.1', npm_config_editor: 'vim' },
			editor: 'vscode',
		},
		{
			env: { npm_config_user_agent: 'pnpm/10.33.2', npm_config_editor: 'zed' },
			editor: 'vscode',
		},
	] as const;
	for (const { env, editor } of cases) {
		const root = await makeWorkspace();
		const host = runtime(root, { env });
		const program = new CreateProgram();
		const options = await program.interact(program.validate(['my-app', '--yes'], host), host);
		expect(options.editor).toBe(editor);
	}
});

test('--editor writes only the chosen editor settings, and the README is the same for every editor', async () => {
	const written = {
		vscode: ['.vscode/extensions.json', '.vscode/settings.json'],
		zed: ['.zed/settings.json'],
		none: [],
	} as const;
	for (const editor of ['vscode', 'zed', 'none'] as const) {
		const root = await makeWorkspace();
		const host = runtime(root, {
			env: { npm_config_user_agent: 'pnpm/10.33.2', TERM_PROGRAM: 'zed' },
		});
		await new CreateProgram().run(
			['my-app', '--editor', editor, '--no-install', '--no-git'],
			host,
		);

		const appRoot = join(root, 'my-app');
		const editorFiles = [
			...(await readdir(join(appRoot, '.vscode')).catch(() => [])).map(
				(name) => `.vscode/${name}`,
			),
			...(await readdir(join(appRoot, '.zed')).catch(() => [])).map((name) => `.zed/${name}`),
		].sort();
		expect(editorFiles).toEqual(written[editor]);
		for (const file of written[editor]) {
			await expect(readFile(join(appRoot, file), 'utf-8')).resolves.toBe(
				await readFile(new URL(`../templates/common/${file}`, import.meta.url), 'utf-8'),
			);
		}

		const readme = await readFile(join(appRoot, 'README.md'), 'utf-8');
		expect(readme).not.toContain('{{');
		expect(readme).not.toContain('.vscode/');
		expect(readme).not.toContain('.zed/');
	}
});

// Zed's TSX grammar cannot parse `@{`, `@for` or `<style>`, so a TSX mapping breaks highlighting.
test('the Zed settings install the TSRX extension and never open .tsrx as TSX', async () => {
	const settings = JSON.parse(
		await readFile(new URL('../templates/common/.zed/settings.json', import.meta.url), 'utf-8'),
	) as unknown;
	expect(settings).toEqual({ auto_install_extensions: { tsrx: true } });
});

test('--editor= form is accepted and an unknown editor lists the valid ones', async () => {
	const root = await makeWorkspace();
	const program = new CreateProgram();

	expect(program.validate(['my-app', '--editor=none'], runtime(root)).editor).toBe('none');
	expect(() => program.validate(['my-app', '--editor', 'vim'], runtime(root))).toThrow(
		'Unsupported editor: vim. Use vscode, zed, none.',
	);
	expect(() => program.validate(['my-app', '--editor'], runtime(root))).toThrow(
		'Missing value for --editor.',
	);
});

test('lists --editor in the help output', async () => {
	const root = await makeWorkspace();
	const stdoutWrites: string[] = [];

	await new CreateProgram().run(['--help'], runtime(root, { stdoutWrites }));

	expect(stdoutWrites.join('')).toContain('  --editor <name>   vscode, zed, or none\n');
});

test('creates a minimal Markless Router app with TSRX pages and Nitro-backed deps', async () => {
	const root = await makeWorkspace();

	const program = new CreateProgram();
	const input = program.validate(['my-app', '--yes'], runtime(root));
	const options = await program.interact(input, runtime(root));
	await program.execute({ ...options, install: false, git: false }, runtime(root));

	const appRoot = join(root, 'my-app');
	const packageJson = JSON.parse(await readFile(join(appRoot, 'package.json'), 'utf-8')) as {
		dependencies?: Record<string, string>;
		devDependencies?: Record<string, string>;
		scripts: Record<string, string>;
	};
	const viteConfig = await readFile(join(appRoot, 'vite.config.ts'), 'utf-8');
	const gitignore = await readFile(join(appRoot, '.gitignore'), 'utf-8');
	const tsconfig = JSON.parse(await readFile(join(appRoot, 'tsconfig.json'), 'utf-8')) as {
		contentMappers?: Array<{ package: string; extensions: string[] }>;
		tsrx?: { compiler?: string };
		compilerOptions: Record<string, unknown>;
		include: string[];
	};
	const vscodeSettings = JSON.parse(
		await readFile(join(appRoot, '.vscode/settings.json'), 'utf-8'),
	) as unknown;
	const vscodeExtensions = JSON.parse(
		await readFile(join(appRoot, '.vscode/extensions.json'), 'utf-8'),
	) as unknown;

	expect(packageJson.scripts).toMatchObject({
		build: 'vp build',
		check: 'vp check && vp run typecheck',
		dev: 'vp dev',
		fmt: 'vp fmt',
		lint: 'vp lint',
		preview: 'vp preview',
		test: 'vp test run',
		'test:watch': 'vp test',
		typecheck: 'node scripts/route-types.mjs && tsc --runExternalCode',
	});
	expect(packageJson.dependencies).toMatchObject({
		'@markless/router': expect.any(String),
		'@markless/core': expect.any(String),
		'vite-plus': expect.any(String),
	});
	expect(packageJson.dependencies).not.toHaveProperty('nitro');
	expect(Object.keys(packageJson.devDependencies ?? {}).toSorted()).toEqual([
		'@markless/compiler',
		'@tsrx/content-mapper',
		'@tsrx/oxc',
		'typescript',
		'vite',
	]);
	// The TSRX extension claims `.tsrx` itself; a `files.associations` entry would name a language id it no longer has.
	expect(vscodeSettings).toEqual({
		'js/ts.experimental.useTsgo': true,
		'js/ts.tsdk.path': 'node_modules/typescript',
		'tsrx.autoClosingTags.enabled': true,
		'emmet.includeLanguages': {
			tsrx: 'html',
		},
	});
	expect(vscodeExtensions).toEqual({
		recommendations: ['TSRX.tsrx-vscode-plugin', 'TypeScriptTeam.native-preview'],
	});
	await expect(exists(join(appRoot, '.zed'))).resolves.toBe(false);
	await expect(exists(join(appRoot, 'AGENTS.md'))).resolves.toBe(false);
	await expect(exists(join(appRoot, 'CLAUDE.md'))).resolves.toBe(false);
	await expect(exists(join(appRoot, '.claude'))).resolves.toBe(false);
	await expect(exists(join(appRoot, '.codex'))).resolves.toBe(false);
	await expect(exists(join(appRoot, '.gemini'))).resolves.toBe(false);
	await expect(exists(join(appRoot, '.copilot'))).resolves.toBe(false);
	await expect(exists(join(appRoot, '.cursor'))).resolves.toBe(false);
	expect(packageJson.scripts).not.toHaveProperty('doctor');
	await expect(readdir(join(appRoot, 'scripts'))).resolves.toEqual(['route-types.mjs']);
	await expect(exists(join(appRoot, 'pages/index.tsrx'))).resolves.toBe(true);
	await expect(exists(join(appRoot, 'public'))).resolves.toBe(true);
	await expect(exists(join(appRoot, 'nitro.config.ts'))).resolves.toBe(false);
	await expect(exists(join(appRoot, 'markless.config.ts'))).resolves.toBe(false);
	await expect(exists(join(appRoot, 'src/pages'))).resolves.toBe(false);
	await expect(exists(join(appRoot, 'pages/api'))).resolves.toBe(false);
	await expect(readFile(join(appRoot, 'vite.config.ts'), 'utf-8')).resolves.toContain(
		"import { router } from '@markless/router/vite';",
	);
	expect(viteConfig).toContain('plugins: [markless(), router()]');
	expect(viteConfig).not.toContain('@vitejs/devtools');
	expect(viteConfig).not.toContain('DevTools');
	expect(viteConfig).not.toContain('nitro()');
	expect(gitignore).toBe(GITIGNORE);
	await expect(exists(join(appRoot, 'gitignore'))).resolves.toBe(false);
	await expect(readFile(join(appRoot, 'tsconfig.json'), 'utf-8')).resolves.not.toContain('tsx');
	await expect(exists(join(appRoot, 'pages/index.tsx'))).resolves.toBe(false);
	expect(tsconfig.contentMappers).toEqual([
		{ package: '@tsrx/content-mapper', extensions: ['.tsrx'] },
	]);
	expect(tsconfig.tsrx?.compiler).toBe('@markless/compiler/editor');
	// The content mapper hands TypeScript JSX; without a jsx setting every element is TS17004.
	expect(tsconfig.compilerOptions).toEqual({
		jsx: 'preserve',
		noEmit: true,
		allowImportingTsExtensions: true,
		skipLibCheck: true,
		types: ['vite/client'],
	});
	expect(tsconfig.include).toEqual([
		'.output/markless/types/routes.d.ts',
		'document.tsrx',
		'pages',
		'vite.config.ts',
	]);
	await expect(exists(join(appRoot, 'markless-router-env.d.ts'))).resolves.toBe(false);
	expect(viteConfig).not.toContain('markless-router-env');
	expect(viteConfig).toContain("lint: {\n\t\tcategories: { correctness: 'error' },\n\t},");
	expect(viteConfig).toContain("ignorePatterns: ['**/*.tsrx', 'pnpm-workspace.yaml'],");
	// `test` passes on a new app before it has a test file.
	expect(viteConfig).toContain('test: {\n\t\tpassWithNoTests: true,\n\t},');
});

// `npm pack` in a child process took 2 to 7 s at load average 90 to 110 on 18 cores, about 0.6 s of it CPU.
test('packs no repository agent configuration templates', async () => {
	const cache = await makeWorkspace();
	const cliRoot = new URL('..', import.meta.url);
	const { stdout } = await execFileAsync('npm', ['pack', '--dry-run', '--json'], {
		cwd: cliRoot,
		env: { ...process.env, npm_config_cache: cache },
	});
	// npm 11 and earlier report `npm pack --json` as an array of package summaries; npm 12
	// reports an object keyed by package name. Accept either so the assertions below stay
	// about the packed file list rather than the installed npm's report shape.
	type PackReport = { files: Array<{ path: string }> };
	const report = JSON.parse(stdout) as PackReport[] | Record<string, PackReport>;
	const [{ files }] = Array.isArray(report) ? report : Object.values(report);
	const packedPaths = files.map((file) => file.path);

	expect(packedPaths).not.toContain('templates/common/AGENTS.md');
	expect(packedPaths).not.toContain(
		'templates/common/.claude/skills/markless-debugging/SKILL.md',
	);
	expect(packedPaths).not.toContain('templates/common/scripts/markless-doctor.mjs');
	expect(packedPaths).toContain('templates/common/gitignore');
	expect(packedPaths).not.toContain('templates/common/.gitignore');
}, 30_000);

test('every starter type-checks exactly the files and folders it writes, with the TypeScript 7 editor setup', async () => {
	for (const starter of STARTER_CHOICES.map((choice) => choice.value)) {
		const root = await makeWorkspace();
		await new CreateProgram().run(
			['typed-app', '--starter', starter, '--editor', 'vscode', '--no-install', '--no-git'],
			runtime(root),
		);
		const appRoot = join(root, 'typed-app');
		const tsconfig = JSON.parse(await readFile(join(appRoot, 'tsconfig.json'), 'utf-8')) as {
			contentMappers: unknown;
			tsrx: unknown;
			compilerOptions: Record<string, unknown>;
			include: string[];
		};
		expect(tsconfig.contentMappers, starter).toEqual([
			{ package: '@tsrx/content-mapper', extensions: ['.tsrx'] },
		]);
		expect(tsconfig.tsrx, starter).toEqual({ compiler: '@markless/compiler/editor' });
		expect(tsconfig.compilerOptions.plugins, starter).toBeUndefined();
		const [routeTypes, ...written] = tsconfig.include;
		expect(routeTypes, starter).toBe('.output/markless/types/routes.d.ts');
		for (const path of written) {
			await expect(exists(join(appRoot, path)), `${starter} ${path}`).resolves.toBe(true);
		}
		const settings = JSON.parse(
			await readFile(join(appRoot, '.vscode/settings.json'), 'utf-8'),
		) as Record<string, unknown>;
		expect(settings, starter).toMatchObject({
			'js/ts.experimental.useTsgo': true,
			'tsrx.autoClosingTags.enabled': true,
			'emmet.includeLanguages': { tsrx: 'html' },
		});
		const extensions = JSON.parse(
			await readFile(join(appRoot, '.vscode/extensions.json'), 'utf-8'),
		) as { recommendations: string[] };
		expect(extensions.recommendations, starter).toEqual([
			'TSRX.tsrx-vscode-plugin',
			'TypeScriptTeam.native-preview',
		]);
	}
	const includes = async (starter: string) => {
		const root = await makeWorkspace();
		await new CreateProgram().run(
			['typed-app', '--starter', starter, '--no-install', '--no-git'],
			runtime(root),
		);
		return (
			JSON.parse(await readFile(join(root, 'typed-app/tsconfig.json'), 'utf-8')) as {
				include: string[];
			}
		).include.slice(1);
	};
	expect(await includes('full-stack')).toEqual([
		'api',
		'document.tsrx',
		'middleware',
		'pages',
		'test',
		'vite.config.ts',
	]);
	expect(await includes('docs')).toEqual([
		'components',
		'document.tsrx',
		'pages',
		'vite.config.ts',
	]);
});

test('generates app and full-stack status pages under pages', async () => {
	await Promise.all(
		(['app', 'full-stack'] as const).map(async (starter) => {
			const root = await makeWorkspace();
			const program = new CreateProgram();

			await program.run(
				[`${starter}-app`, '--starter', starter, '--no-install', '--no-git'],
				runtime(root),
			);

			const appRoot = join(root, `${starter}-app`);
			const tsconfigJson = await readFile(join(appRoot, 'tsconfig.json'), 'utf-8');
			const gitignore = await readFile(join(appRoot, '.gitignore'), 'utf-8');

			await expect(exists(join(appRoot, 'pages/404.tsrx'))).resolves.toBe(true);
			await expect(exists(join(appRoot, 'pages/500.tsrx'))).resolves.toBe(true);
			await expect(exists(join(appRoot, '404.tsrx'))).resolves.toBe(false);
			await expect(exists(join(appRoot, '500.tsrx'))).resolves.toBe(false);
			expect(tsconfigJson).toContain('"pages"');
			expect(tsconfigJson).toContain('"compiler": "@markless/compiler/editor"');
			expect(tsconfigJson).not.toContain('"404.tsrx"');
			expect(tsconfigJson).not.toContain('"500.tsrx"');
			expect(gitignore).toBe(GITIGNORE);
			await expect(exists(join(appRoot, 'gitignore'))).resolves.toBe(false);
		}),
	);
});

test('generates docs with MDX routes and the components they show', async () => {
	const root = await makeWorkspace();
	const program = new CreateProgram();

	await program.run(['docs-app', '--starter', 'docs', '--no-install', '--no-git'], runtime(root));

	const appRoot = join(root, 'docs-app');
	const viteConfig = await readFile(join(appRoot, 'vite.config.ts'), 'utf-8');
	const indexMdx = await readFile(join(appRoot, 'pages/index.mdx'), 'utf-8');
	const catchAllMdx = await readFile(join(appRoot, 'pages/docs/[...slug].mdx'), 'utf-8');

	await expect(exists(join(appRoot, 'document.tsrx'))).resolves.toBe(true);
	await expect(exists(join(appRoot, 'pages/index.tsrx'))).resolves.toBe(false);
	await expect(exists(join(appRoot, 'pages/docs/index.mdx'))).resolves.toBe(true);
	await expect(readdir(join(appRoot, 'components'))).resolves.toEqual(['docs']);
	await expect(
		readdir(join(appRoot, 'components/docs')).then((names) => names.toSorted()),
	).resolves.toEqual(['Article.tsrx', 'Nav.tsrx']);
	expect(indexMdx).toContain('# Markless Router Docs');
	expect(catchAllMdx).toContain('<Nav />');
	expect(catchAllMdx).toContain('<Article title="Guide">');
	expect(catchAllMdx).toContain('</Article>');
	expect(catchAllMdx).toContain("import Article from '../../components/docs/Article.tsrx';");
	expect(viteConfig).not.toContain('mdx');

	await expect(exists(join(appRoot, 'content'))).resolves.toBe(false);
	await expect(exists(join(appRoot, 'collections'))).resolves.toBe(false);
	await expect(exists(join(appRoot, 'pages/api'))).resolves.toBe(false);
	await expect(exists(join(appRoot, 'nitro.config.ts'))).resolves.toBe(false);
});

test('scaffolded manifests pin every dependency to an exact version, @markless to the publishing cli version', async () => {
	const cliManifest = JSON.parse(
		await readFile(new URL('../package.json', import.meta.url), 'utf-8'),
	) as { version: string };
	expect(cliManifest.version).toMatch(/^\d+\.\d+\.\d+/);
	const expectedRange = cliManifest.version;

	await Promise.all(
		(['node', 'bun'] as const).map(async (format) => {
			const root = await makeWorkspace();
			const program = new CreateProgram();

			await program.run(
				[`${format}-pin-app`, '--format', format, '--no-install', '--no-git'],
				runtime(root),
			);

			const appManifest = JSON.parse(
				await readFile(join(root, `${format}-pin-app/package.json`), 'utf-8'),
			) as { dependencies: Record<string, string>; devDependencies: Record<string, string> };

			expect(appManifest.dependencies['@markless/core']).toBe(expectedRange);
			expect(appManifest.dependencies['@markless/router']).toBe(expectedRange);
			expect(appManifest.devDependencies['@markless/analyzer']).toBeUndefined();
			expect(appManifest.devDependencies['@markless/compiler']).toBe(expectedRange);
			expect(appManifest.devDependencies['@markless/typescript-plugin']).toBeUndefined();
			for (const [name, range] of [
				...Object.entries(appManifest.dependencies),
				...Object.entries(appManifest.devDependencies),
			]) {
				expect(range, `${format} dep ${name}`).not.toContain('workspace:');
				expect(range, `${format} dep ${name}`).not.toContain('catalog:');
				expect(range, `${format} dep ${name}`).not.toContain('link:');
				expect(range, `${format} dep ${name}`).not.toContain('file:');
				expect(range, `${format} dep ${name}`).toMatch(
					/^(npm:@[\w-]+\/[\w-]+@)?\d+\.\d+\.\d+(-[\w.-]+)?$/,
				);
			}
		}),
	);
});

test('a node-format manifest lets npm and pnpm install the vite-plus vite alias', async () => {
	const root = await makeWorkspace();
	await new CreateProgram().run(['alias-app', '--no-install', '--no-git'], runtime(root));

	const manifest = JSON.parse(await readFile(join(root, 'alias-app/package.json'), 'utf-8')) as {
		devDependencies: Record<string, string>;
		overrides?: Record<string, string>;
		pnpm?: unknown;
	};

	// The alias installs under vite-plus-core's own version, outside the exact vite peer the router and bundler declare:
	// npm refuses the install unless the override names it, written out because npm 10 cannot follow `$vite`; pnpm's rule lives in pnpm-workspace.yaml.
	expect(manifest.devDependencies.vite).toMatch(/^npm:@voidzero-dev\/vite-plus-core@/);
	expect(manifest.overrides).toMatchObject({ vite: manifest.devDependencies.vite });
	// pnpm 12 ignores the `pnpm` field and warns about it on every command.
	expect(manifest.pnpm).toBeUndefined();
});

const TSRX_OXC = 'npm:@tsrx/oxc@0.25.0';
const VITE = 'npm:@voidzero-dev/vite-plus-core@1.3.0';

test('an app of its own names the .tsrx linter where its package manager reads overrides, with no postinstall', async () => {
	const linters = { oxfmt: TSRX_OXC, oxlint: TSRX_OXC };
	const cases = [
		['npm/11.6.2', 'node', { overrides: { ...linters, vite: VITE } }],
		['bun/1.3.14', 'bun', { overrides: linters }],
		['yarn/4.17.1', 'node', { overrides: { vite: VITE }, resolutions: linters }],
		['pnpm/12.29.0', 'node', { overrides: { vite: VITE } }],
	] as const;
	for (const [userAgent, format, settings] of cases) {
		const root = await makeWorkspace();
		await new CreateProgram().run(
			['app', '--yes', '--format', format, '--no-install', '--no-git', '--agents', 'none'],
			runtime(root, { env: { npm_config_user_agent: userAgent } }),
		);
		const { overrides, resolutions, scripts } = JSON.parse(
			await readFile(join(root, 'app/package.json'), 'utf-8'),
		) as Record<string, Record<string, string>>;
		expect({ overrides, resolutions }, userAgent).toEqual(settings);
		expect(scripts, userAgent).not.toHaveProperty('postinstall');
	}
});

test('an app inside a workspace sets up the .tsrx linter itself, because only the root is read for overrides', async () => {
	const root = await makeWorkspace();
	await writeFiles(root, {
		'package.json': '{ "name": "host", "private": true, "workspaces": ["packages/*"] }\n',
	});
	await new CreateProgram().run(
		['packages/app', '--yes', '--no-install', '--no-git', '--agents', 'none'],
		runtime(root, { env: { npm_config_user_agent: 'npm/11.6.2' } }),
	);
	const manifest = JSON.parse(
		await readFile(join(root, 'packages/app/package.json'), 'utf-8'),
	) as { scripts: Record<string, string>; overrides: Record<string, string> };
	expect(manifest.scripts.postinstall).toContain('setupCompatibility()');
	expect(manifest.overrides).toEqual({ vite: VITE });
});

test('a pnpm app gets its own pnpm-workspace.yaml in the syntax the installing pnpm reads', async () => {
	const cases = [
		['pnpm/12.29.0 npm/? node/v24.15.0', "  'vite:peer': '*'\n"],
		['pnpm/12.16.0 npm/? node/v24.15.0', 'peerDependencyRules:\n  allowAny:\n    - vite\n'],
		['pnpm/10.33.2 npm/? node/v24.15.0', 'peerDependencyRules:\n  allowAny:\n    - vite\n'],
	] as const;
	for (const [userAgent, settings] of cases) {
		const root = await makeWorkspace();
		await new CreateProgram().run(
			['pnpm-app', '--yes', '--no-install', '--no-git', '--agents', 'none'],
			runtime(root, { env: { npm_config_user_agent: userAgent } }),
		);
		await expect(
			readFile(join(root, 'pnpm-app/pnpm-workspace.yaml'), 'utf-8'),
			userAgent,
		).resolves.toBe(`overrides:\n  oxfmt: ${TSRX_OXC}\n  oxlint: ${TSRX_OXC}\n${settings}`);
	}

	const root = await makeWorkspace();
	await new CreateProgram().run(
		['npm-app', '--yes', '--no-install', '--no-git', '--agents', 'none'],
		runtime(root, { env: { npm_config_user_agent: 'npm/11.6.2 node/v24.15.0' } }),
	);
	await expect(exists(join(root, 'npm-app/pnpm-workspace.yaml'))).resolves.toBe(false);
});

test('tells every package manager a dev command it accepts, in the output and the README', async () => {
	const cases = [
		['npm/11.6.2', 'node', 'npm run dev'],
		['pnpm/10.33.2', 'node', 'pnpm run dev'],
		['yarn/4.17.1', 'node', 'yarn run dev'],
		['bun/1.3.14', 'bun', 'bun run dev'],
	] as const;
	for (const [userAgent, format, command] of cases) {
		const root = await makeWorkspace();
		const stdoutWrites: string[] = [];
		await new CreateProgram().run(
			[
				'dev-app',
				'--format',
				format,
				'--yes',
				'--no-install',
				'--no-git',
				'--agents',
				'none',
			],
			runtime(root, { env: { npm_config_user_agent: userAgent }, stdoutWrites }),
		);
		const readme = await readFile(join(root, 'dev-app/README.md'), 'utf-8');

		expect(stdoutWrites.join(''), userAgent).toContain(`\n  ${command}\n`);
		expect(readme, userAgent).toContain(`\n${command}\n`);
		for (const script of ['test', 'typecheck', 'build']) {
			expect(readme, userAgent).toContain(`\n${command.replace(/dev$/, script)}\n`);
		}
	}
});

test('every starter document gives its pages the project name as their title', async () => {
	for (const starter of STARTER_CHOICES.map((choice) => choice.value)) {
		const root = await makeWorkspace();
		await new CreateProgram().run(
			['titled-app', '--starter', starter, '--no-install', '--no-git'],
			runtime(root),
		);

		await expect(
			readFile(join(root, 'titled-app/document.tsrx'), 'utf-8'),
			starter,
		).resolves.toContain('<title>titled-app</title>');
	}
});

test('rejects --yes without a positional target', async () => {
	const root = await makeWorkspace();
	const program = new CreateProgram();

	expect(() => program.validate(['--yes'], runtime(root))).toThrow(
		'Project name is required when running non-interactively.',
	);
});

const writeFiles = async (root: string, files: Record<string, string>) => {
	for (const [path, contents] of Object.entries(files)) {
		const full = join(root, path);
		await mkdir(dirname(full), { recursive: true });
		await writeFile(full, contents);
	}
};

const hostManifest = (workspaces: unknown) =>
	`${JSON.stringify({ name: 'host', private: true, workspaces }, null, 2)}\n`;

/**
 * The host workspace shape every lane is scaffolded into: a root declaring
 * `packages/*` plus one real member.
 */
const hostWorkspaceFiles = (flavor: ManagerFlavor): Record<string, string> => {
	const member = {
		'packages/member/package.json': `${JSON.stringify({ name: 'member', version: '1.0.0' }, null, 2)}\n`,
	};

	if (flavor === 'pnpm') {
		return { ...member, 'pnpm-workspace.yaml': "packages:\n  - 'packages/*'\n" };
	}
	if (flavor === 'yarn-berry') {
		return { ...member, 'package.json': hostManifest(['packages/*']), 'yarn.lock': '' };
	}
	return { ...member, 'package.json': hostManifest(['packages/*']) };
};

const detect = async (
	root: string,
	manager: PackageManager,
	targetDir: string,
	userAgent?: string,
) =>
	await detectEnclosingWorkspace({
		env: { npm_config_user_agent: userAgent ?? `${manager}/1.0.0` },
		fs: runtime(root).fs,
		manager,
		targetDir,
	});

// A workspace root above the fixture belongs to the machine running the test,
// not to the fixture, so negative assertions only look inside the fixture.
const insideFixture = (found: EnclosingWorkspace | null, root: string) =>
	found && found.root.startsWith(root) ? found : null;

const MANAGER_LANES = [
	{
		flavor: 'npm',
		format: 'node',
		manager: 'npm',
		standaloneArgs: ['install', '--workspaces=false'],
		userAgent: 'npm/12.0.1 node/v24.15.0',
	},
	{
		flavor: 'pnpm',
		format: 'node',
		manager: 'pnpm',
		standaloneArgs: ['install'],
		userAgent: 'pnpm/10.33.2 npm/? node/v24.15.0',
	},
	{
		flavor: 'yarn-classic',
		format: 'node',
		manager: 'yarn',
		standaloneArgs: ['install'],
		userAgent: 'yarn/1.22.22 npm/? node/v24.15.0',
	},
	{
		flavor: 'yarn-berry',
		format: 'node',
		manager: 'yarn',
		standaloneArgs: ['install'],
		userAgent: 'yarn/4.17.1 npm/? node/v24.15.0',
	},
	{
		flavor: 'bun',
		format: 'node',
		manager: 'bun',
		standaloneArgs: ['install'],
		userAgent: 'bun/1.3.14 npm/? node/v24.15.0',
	},
] as const satisfies readonly {
	flavor: ManagerFlavor;
	format: 'node';
	manager: PackageManager;
	standaloneArgs: readonly string[];
	userAgent: string;
}[];

/**
 * Drives the production path — validate, interact (which is where detection
 * runs), then the same install step `execute` calls — and hands back everything
 * the CLI would have done to the outside world.
 */
const installThroughCli = async (
	root: string,
	lane: (typeof MANAGER_LANES)[number],
	appPath: string,
) => {
	const spawnCalls: SpawnCall[] = [];
	const stdoutWrites: string[] = [];
	const host = runtime(root, {
		env: { npm_config_user_agent: lane.userAgent },
		spawnCalls,
		stdoutWrites,
	});
	const targetDir = join(root, appPath);
	await mkdir(targetDir, { recursive: true });

	const program = new CreateProgram();
	const input = program.validate(
		[appPath, '--yes', '--agents', 'none', '--format', lane.format],
		host,
	);
	const created = await program.interact(input, host);
	await installDependencies(created, targetDir, host);

	return { created, spawnCalls, stdoutWrites, targetDir };
};

/**
 * Drives the whole CLI, including `execute`, which is where the enclosing
 * workspace config is written. Returns everything the run did to the outside
 * world.
 */
const runThroughCli = async (
	root: string,
	lane: (typeof MANAGER_LANES)[number],
	appPath: string,
	extraArgs: readonly string[] = [],
) => {
	const spawnCalls: SpawnCall[] = [];
	const stdoutWrites: string[] = [];
	const host = runtime(root, {
		env: { npm_config_user_agent: lane.userAgent },
		spawnCalls,
		stdoutWrites,
	});

	await new CreateProgram().run(
		[appPath, '--yes', '--agents', 'none', '--no-git', '--format', lane.format, ...extraArgs],
		host,
	);

	return { spawnCalls, stdoutWrites, targetDir: join(root, appPath) };
};

const lane = (flavor: ManagerFlavor) => MANAGER_LANES.find((entry) => entry.flavor === flavor)!;

/**
 * One case per config format, each carrying the formatting a real repo has:
 * comments, a non-default indent, tabs, a single-line array, the object form of
 * `workspaces`. `after` is written out in full so the assertion is byte-exact
 * rather than "parses to the same thing".
 */
const JOIN_CASES = [
	{
		after: [
			'# workspace packages and the shared catalog',
			'packages:',
			"    - 'packages/*'",
			"    - 'nested/newapp'",
			'',
			'catalogs:',
			'    default:',
			'        vite: ^7.0.0',
			'',
		].join('\n'),
		before: [
			'# workspace packages and the shared catalog',
			'packages:',
			"    - 'packages/*'",
			'',
			'catalogs:',
			'    default:',
			'        vite: ^7.0.0',
			'',
		].join('\n'),
		configFile: 'pnpm-workspace.yaml',
		flavor: 'pnpm',
		what: 'a commented, four-space pnpm-workspace.yaml',
	},
	{
		after: '{\n  "name": "host",\n  "private": true,\n  "workspaces": [\n    "packages/*",\n    "nested/newapp"\n  ]\n}\n',
		before: '{\n  "name": "host",\n  "private": true,\n  "workspaces": [\n    "packages/*"\n  ]\n}\n',
		configFile: 'package.json',
		flavor: 'npm',
		what: 'a two-space package.json with a multi-line workspaces array',
	},
	{
		after: '{\n\t"name": "host",\n\t"workspaces": ["packages/*", "nested/newapp"],\n\t"private": true\n}\n',
		before: '{\n\t"name": "host",\n\t"workspaces": ["packages/*"],\n\t"private": true\n}\n',
		configFile: 'package.json',
		flavor: 'yarn-classic',
		what: 'a tab-indented package.json whose workspaces array is on one line',
	},
	{
		after: '{\n\t"name": "host",\n\t"private": true,\n\t"workspaces": [\n\t\t"packages/*",\n\t\t"nested/newapp"\n\t]\n}\n',
		before: '{\n\t"name": "host",\n\t"private": true,\n\t"workspaces": [\n\t\t"packages/*"\n\t]\n}\n',
		configFile: 'package.json',
		extraHost: { 'yarn.lock': '' },
		flavor: 'yarn-berry',
		what: 'a tab-indented package.json with a multi-line workspaces array',
	},
	{
		after: '{\n  "name": "host",\n  "workspaces": {\n    "nohoist": ["**/left-pad"],\n    "packages": ["packages/*", "nested/newapp"]\n  }\n}\n',
		before: '{\n  "name": "host",\n  "workspaces": {\n    "nohoist": ["**/left-pad"],\n    "packages": ["packages/*"]\n  }\n}\n',
		configFile: 'package.json',
		flavor: 'bun',
		what: 'the object form of workspaces, written into its packages key',
	},
] as const satisfies readonly {
	after: string;
	before: string;
	configFile: string;
	extraHost?: Record<string, string>;
	flavor: ManagerFlavor;
	what: string;
}[];

test('joining writes exactly one member entry and leaves every other byte alone', async () => {
	for (const joinCase of JOIN_CASES) {
		const root = await makeWorkspace();
		const hostFiles = {
			[joinCase.configFile]: joinCase.before,
			...('extraHost' in joinCase ? joinCase.extraHost : {}),
		};
		await writeFiles(root, hostFiles);

		const { spawnCalls, stdoutWrites } = await runThroughCli(
			root,
			lane(joinCase.flavor),
			'nested/newapp',
			['--workspace'],
		);

		await expect(
			readFile(join(root, joinCase.configFile), 'utf-8'),
			`${joinCase.flavor}: ${joinCase.what}`,
		).resolves.toBe(joinCase.after);
		// The install runs at the workspace root: that is the only directory the
		// manager resolves the app from now that it is a declared member.
		expect(spawnCalls, joinCase.flavor).toEqual([
			{ args: ['install'], command: lane(joinCase.flavor).manager, cwd: root },
		]);
		expect(stdoutWrites.join(''), joinCase.flavor).toContain(
			`Added "nested/newapp" to ${joinCase.configFile} and installing at ${root}`,
		);
		expect(stdoutWrites.join(''), joinCase.flavor).not.toContain('is not one of its members');
	}
});

test('leaves the enclosing config untouched unless the user asked to join', async () => {
	for (const joinCase of JOIN_CASES) {
		for (const args of [[], ['--no-workspace']]) {
			const root = await makeWorkspace();
			await writeFiles(root, {
				[joinCase.configFile]: joinCase.before,
				...('extraHost' in joinCase ? joinCase.extraHost : {}),
			});

			const { spawnCalls, targetDir } = await runThroughCli(
				root,
				lane(joinCase.flavor),
				'nested/newapp',
				args,
			);

			await expect(
				readFile(join(root, joinCase.configFile), 'utf-8'),
				`${joinCase.flavor} with ${args.join(' ') || 'no flag'}`,
			).resolves.toBe(joinCase.before);
			expect(spawnCalls[0]?.cwd, joinCase.flavor).toBe(targetDir);
		}
	}
});

test('tells a default run that joining was an option, and a chosen run nothing of the sort', async () => {
	const root = await makeWorkspace();
	await writeFiles(root, hostWorkspaceFiles('pnpm'));
	const fallback = await runThroughCli(root, lane('pnpm'), 'nested/newapp');

	expect(fallback.stdoutWrites.join('')).toContain(
		'Pass --workspace to add it to that workspace instead.',
	);

	const chosen = await makeWorkspace();
	await writeFiles(chosen, hostWorkspaceFiles('pnpm'));
	const explicit = await runThroughCli(chosen, lane('pnpm'), 'nested/newapp', ['--no-workspace']);

	expect(explicit.stdoutWrites.join('')).toContain('is not one of its members');
	expect(explicit.stdoutWrites.join('')).not.toContain('Pass --workspace');
});

test('refuses, explains, and still succeeds when a declared member cannot install on its own', async () => {
	// bun swallows --ignore-workspace and hoists anyway, and yarn classic has no
	// equivalent flag. Installing nothing is the honest outcome.
	for (const flavor of ['yarn-classic', 'bun'] as const) {
		const root = await makeWorkspace();
		await writeFiles(root, hostWorkspaceFiles(flavor));

		const { spawnCalls, stdoutWrites } = await runThroughCli(
			root,
			lane(flavor),
			'packages/newapp',
			['--no-workspace'],
		);
		const output = stdoutWrites.join('');
		const manager = lane(flavor).manager;

		expect(spawnCalls, flavor).toEqual([]);
		expect(output, flavor).toContain('Skipped installing dependencies.');
		expect(output, flavor).toContain(
			`packages/newapp is inside the ${manager} workspace at ${root}, and ${manager} provides no way to install a workspace member on its own.`,
		);
		expect(output, flavor).toContain(
			`To install: run \`${manager} install\` at ${root}, or move packages/newapp outside that workspace.`,
		);
		// A skipped install is not a failed one: the app is still scaffolded.
		await expect(exists(join(root, 'packages/newapp', 'package.json')), flavor).resolves.toBe(
			true,
		);
	}
});

test('installs a declared member on its own when the manager offers a way to', async () => {
	const expected: Record<string, readonly string[]> = {
		npm: ['install', '--workspaces=false'],
		pnpm: ['install'],
		'yarn-berry': ['install'],
	};

	for (const flavor of ['npm', 'pnpm', 'yarn-berry'] as const) {
		const root = await makeWorkspace();
		await writeFiles(root, hostWorkspaceFiles(flavor));

		const { spawnCalls, stdoutWrites, targetDir } = await runThroughCli(
			root,
			lane(flavor),
			'packages/newapp',
			['--no-workspace'],
		);

		expect(spawnCalls, flavor).toEqual([
			{ args: [...expected[flavor]!], command: lane(flavor).manager, cwd: targetDir },
		]);
		expect(stdoutWrites.join(''), flavor).toContain(
			`packages/newapp is inside the ${lane(flavor).manager} workspace at ${root}, but --no-workspace was passed`,
		);
		await expect(exists(join(targetDir, 'yarn.lock'))).resolves.toBe(flavor === 'yarn-berry');
	}
});

/**
 * Drives the interactive flow, answering the workspace question with
 * `workspaceAnswer` and recording every prompt so the copy can be asserted.
 */
const promptThroughCli = async (
	root: string,
	appPath: string,
	workspaceAnswer: 'separate' | 'join' | null,
) => {
	const events: string[] = [];
	const spawnCalls: SpawnCall[] = [];

	await new CreateProgram().run(
		[appPath, '--agents', 'none', '--no-git'],
		runtime(root, {
			env: { npm_config_user_agent: 'pnpm/10.33.2' },
			isTTY: true,
			spawnCalls,
			prompts: {
				intro() {},
				async select({ message, options, initialValue }) {
					events.push(
						`select:${message}:${initialValue}:${options
							.map((option) => `${option.label}|${option.hint}`)
							.join(',')}`,
					);
					if (message === 'What are you building today?') return 'minimal';
					if (message === 'Where should it run?') return 'node';
					if (message === 'Which editor do you use?') return 'vscode';
					if (message === 'Install dependencies now?') return 'yes';
					if (message === 'Initialize git?') return 'no';
					if (message === 'Ready to create?') return 'create';
					if (message === `How should ${appPath} be installed?`) {
						if (!workspaceAnswer) throw new Error('Unexpected workspace prompt.');
						return workspaceAnswer;
					}
					throw new Error(`Unexpected select prompt: ${message}`);
				},
				async multiselect() {
					throw new Error('No agents should be found in this test.');
				},
				async text() {
					throw new Error('The target is passed as an argument.');
				},
				note(message, title) {
					events.push(`note:${title}:${message}`);
				},
				outro() {},
				cancel() {},
			},
		}),
	);

	return { events, spawnCalls };
};

test('asks how to install an app that would land inside a workspace it does not belong to', async () => {
	const root = await makeWorkspace();
	const before = "packages:\n  - 'packages/*'\n";
	await writeFiles(root, { 'pnpm-workspace.yaml': before });

	const { events, spawnCalls } = await promptThroughCli(root, 'newapp', 'join');

	expect(events).toContain(
		`note:undefined:Found a pnpm workspace at ${root}\nnewapp would not be one of its members.`,
	);
	expect(events).toContain(
		`select:How should newapp be installed?:separate:Keep it separate (recommended)|Installs only newapp. ${root} is not modified.,Add it to the pnpm workspace|Adds "newapp" to pnpm-workspace.yaml and installs at ${root}.`,
	);
	expect(events.join('\n')).toContain(`Workspace: Joining ${root}`);
	await expect(readFile(join(root, 'pnpm-workspace.yaml'), 'utf-8')).resolves.toBe(
		"packages:\n  - 'packages/*'\n  - 'newapp'\n",
	);
	expect(spawnCalls).toEqual([{ args: ['install'], command: 'pnpm', cwd: root }]);
	// A member's own pnpm-workspace.yaml would make pnpm treat it as a separate project.
	await expect(exists(join(root, 'newapp/pnpm-workspace.yaml'))).resolves.toBe(false);
});

test('keeps the app separate when the prompt is answered that way', async () => {
	const root = await makeWorkspace();
	const before = "packages:\n  - 'packages/*'\n";
	await writeFiles(root, { 'pnpm-workspace.yaml': before });

	const { events, spawnCalls } = await promptThroughCli(root, 'newapp', 'separate');

	expect(events.join('\n')).toContain(`Workspace: Separate from ${root}`);
	await expect(readFile(join(root, 'pnpm-workspace.yaml'), 'utf-8')).resolves.toBe(before);
	expect(spawnCalls).toEqual([{ args: ['install'], command: 'pnpm', cwd: join(root, 'newapp') }]);
});

test('never asks, and never reports a workspace, for an app that is already a member', async () => {
	const root = await makeWorkspace();
	await writeFiles(root, { 'pnpm-workspace.yaml': "packages:\n  - 'packages/*'\n" });

	// A null answer makes the workspace prompt throw, so reaching the end proves
	// it was never shown.
	const { events, spawnCalls } = await promptThroughCli(root, 'packages/newapp', null);

	expect(events.join('\n')).not.toContain('Workspace:');
	expect(events.join('\n')).not.toContain('would not be one of its members');
	expect(spawnCalls).toEqual([
		{ args: ['install'], command: 'pnpm', cwd: join(root, 'packages/newapp') },
	]);
});

test('parses both workspace flags and defaults --yes to keeping the app separate', async () => {
	const root = await makeWorkspace();
	const program = new CreateProgram();

	expect(program.validate(['my-app', '--yes'], runtime(root)).workspace).toBeUndefined();
	expect(program.validate(['my-app', '--yes', '--workspace'], runtime(root)).workspace).toBe(
		true,
	);
	expect(program.validate(['my-app', '--yes', '--no-workspace'], runtime(root)).workspace).toBe(
		false,
	);
});

test('documents both workspace flags in the help output and the README', async () => {
	const root = await makeWorkspace();
	const stdoutWrites: string[] = [];

	await new CreateProgram().run(['--help'], runtime(root, { stdoutWrites }));

	expect(stdoutWrites.join('')).toContain(
		'  --workspace       Add the app to the enclosing workspace, if there is one',
	);
	expect(stdoutWrites.join('')).toContain(
		'  --no-workspace    Keep the app separate from the enclosing workspace',
	);

	const readme = await readFile(new URL('../README.md', import.meta.url), 'utf-8');
	expect(readme).toContain('--workspace');
	expect(readme).toContain('--no-workspace');
});

test('installs standalone for every manager when the app matches no member declaration', async () => {
	for (const lane of MANAGER_LANES) {
		const root = await makeWorkspace();
		await writeFiles(root, hostWorkspaceFiles(lane.flavor));

		const { created, spawnCalls, stdoutWrites, targetDir } = await installThroughCli(
			root,
			lane,
			'nested/newapp',
		);

		expect(created.enclosingWorkspace?.flavor, lane.flavor).toBe(lane.flavor);
		expect(created.enclosingWorkspace?.root, lane.flavor).toBe(root);
		expect(created.enclosingWorkspace?.isMember, lane.flavor).toBe(false);
		expect(created.enclosingWorkspace?.memberPath, lane.flavor).toBe('nested/newapp');
		expect(spawnCalls, lane.flavor).toEqual([
			{ args: [...lane.standaloneArgs], command: lane.manager, cwd: targetDir },
		]);
		expect(stdoutWrites.join(''), lane.flavor).toContain(
			`Found a ${lane.manager} workspace at ${root}. nested/newapp is not one of its members`,
		);
		// Berry refuses to install from inside its project unless the directory
		// declares itself a separate project with its own lockfile.
		await expect(exists(join(targetDir, 'yarn.lock'))).resolves.toBe(
			lane.flavor === 'yarn-berry',
		);
		// Nothing was written at or below the enclosing root except in the app.
		await expect(exists(join(root, 'node_modules'))).resolves.toBe(false);
		await expect(exists(join(root, 'yarn.lock'))).resolves.toBe(lane.flavor === 'yarn-berry');
	}
});

test('never hands bun the workspace flag it accepts and ignores', async () => {
	const lane = MANAGER_LANES.find((entry) => entry.flavor === 'bun')!;
	const root = await makeWorkspace();
	await writeFiles(root, hostWorkspaceFiles('bun'));

	const { spawnCalls } = await installThroughCli(root, lane, 'nested/newapp');

	// bun 1.3.14 accepts `--ignore-workspace` without error and hoists to the
	// host root anyway, so passing it would look correct and be wrong.
	expect(spawnCalls[0]?.args).toEqual(['install']);
	expect(spawnCalls[0]?.args).not.toContain('--ignore-workspace');
});

test('stays completely silent when the app already matches a member declaration', async () => {
	for (const lane of MANAGER_LANES) {
		const root = await makeWorkspace();
		await writeFiles(root, hostWorkspaceFiles(lane.flavor));

		const { created, spawnCalls, stdoutWrites, targetDir } = await installThroughCli(
			root,
			lane,
			'packages/newapp',
		);

		expect(created.enclosingWorkspace?.isMember, lane.flavor).toBe(true);
		expect(spawnCalls, lane.flavor).toEqual([
			{ args: ['install'], command: lane.manager, cwd: targetDir },
		]);
		expect(stdoutWrites.join(''), lane.flavor).not.toContain('Found a');
		await expect(exists(join(targetDir, 'yarn.lock'))).resolves.toBe(false);
	}
});

test('scaffolding the frameless shape installs only the new app', async () => {
	const root = await makeWorkspace();
	const workspaceYaml = [
		'# Do not add ../native-tsrx here.',
		'packages:',
		"    - 'packages/*'",
		'',
	].join('\n');
	await writeFiles(root, {
		'package.json': hostManifest(undefined),
		'packages/one/package.json': `${JSON.stringify({ name: 'one', version: '1.0.0' }, null, 2)}\n`,
		'packages/two/package.json': `${JSON.stringify({ name: 'two', version: '1.0.0' }, null, 2)}\n`,
		'pnpm-workspace.yaml': workspaceYaml,
	});
	const spawnCalls: SpawnCall[] = [];
	const stdoutWrites: string[] = [];

	await new CreateProgram().run(
		['nested/newapp', '--yes', '--agents', 'none', '--no-git'],
		runtime(root, {
			env: { npm_config_user_agent: 'pnpm/10.33.2' },
			spawnCalls,
			stdoutWrites,
		}),
	);

	expect(spawnCalls).toEqual([
		{
			args: ['install'],
			command: 'pnpm',
			cwd: join(root, 'nested/newapp'),
		},
	]);
	// pnpm stops its walk up at the app's own pnpm-workspace.yaml.
	await expect(exists(join(root, 'nested/newapp/pnpm-workspace.yaml'))).resolves.toBe(true);
	await expect(readFile(join(root, 'pnpm-workspace.yaml'), 'utf-8')).resolves.toBe(workspaceYaml);
	await expect(exists(join(root, 'node_modules'))).resolves.toBe(false);
	await expect(exists(join(root, 'pnpm-lock.yaml'))).resolves.toBe(false);
	await expect(exists(join(root, 'nested/newapp/package.json'))).resolves.toBe(true);
	expect(stdoutWrites.join('')).toContain('is not one of its members');
});

test('installs into a workspace with a fixed npm where the running npm would stop with an error', async () => {
	const root = await makeWorkspace();
	await writeFiles(root, { 'package.json': hostManifest(['packages/*']) });
	const npm = (version: string) => ({
		...lane('npm'),
		userAgent: `npm/${version} node/v22.22.0`,
	});
	const fixed = { command: 'npx', args: ['--yes', 'npm@11.21.3', 'install'] };

	for (const version of ['10.9.4', '11.5.2']) {
		const member = await runThroughCli(root, npm(version), `packages/member-${version}`);
		expect(member.spawnCalls, version).toMatchObject([{ ...fixed, cwd: member.targetDir }]);
		expect(member.stdoutWrites[0]).toContain(`npm ${version} stops with an error`);

		const joined = await runThroughCli(root, npm(version), `joined-${version}`, [
			'--workspace',
		]);
		expect(joined.spawnCalls, version).toMatchObject([{ ...fixed, cwd: root }]);

		const later = await runThroughCli(root, npm(version), `packages/later-${version}`, [
			'--no-install',
		]);
		expect(later.spawnCalls).toEqual([]);
		expect(later.stdoutWrites.join('')).toContain('npx npm@11.21.3 install');

		const alone = await runThroughCli(root, npm(version), `apart/alone-${version}`);
		expect(alone.spawnCalls).toMatchObject([
			{ command: 'npm', args: ['install', '--workspaces=false'] },
		]);
	}

	for (const version of ['11.6.0', '12.0.1']) {
		const member = await runThroughCli(root, npm(version), `packages/member-${version}`);
		expect(member.spawnCalls, version).toMatchObject([{ command: 'npm', args: ['install'] }]);
		expect(member.stdoutWrites.join('')).not.toContain('npx');
	}
});

test('leaves the install command alone when there is no enclosing workspace', () => {
	const plain = {
		args: ['install'],
		command: 'pnpm',
		note: null,
		prepareFiles: [],
		runIn: 'app',
		skipped: false,
	};

	expect(planInstall({ enclosing: null, manager: 'pnpm', target: 'my-app' })).toEqual(plain);

	// Both flags are inert when nothing encloses the app: there is no workspace
	// to join and none to stay out of.
	for (const workspace of [true, false, undefined]) {
		expect(
			planInstall({ enclosing: null, manager: 'pnpm', target: 'my-app', workspace }),
			`--workspace=${String(workspace)}`,
		).toEqual(plain);
	}
});

test('reports no enclosing workspace when nothing in the tree declares one', async () => {
	const root = await makeWorkspace();
	await writeFiles(root, {
		'nested/package.json': `${JSON.stringify({ name: 'plain' }, null, 2)}\n`,
	});

	for (const manager of ['npm', 'pnpm', 'yarn', 'bun'] as const) {
		const found = await detect(root, manager, join(root, 'nested/newapp'));
		expect(insideFixture(found, root), manager).toBe(null);
	}
});

test('walks past a directory gap and keeps the nearest workspace root', async () => {
	const root = await makeWorkspace();
	await writeFiles(root, { 'pnpm-workspace.yaml': "packages:\n  - 'gap/deeper/*'\n" });

	// `gap` and `gap/deeper` hold no manifest at all, and the scan must not
	// stop there: berry was observed claiming a root three levels above a
	// directory with no marker.
	const outer = await detect(root, 'pnpm', join(root, 'gap/deeper/newapp'));
	expect(outer?.root).toBe(root);
	expect(outer?.isMember).toBe(true);

	await writeFiles(root, { 'gap/pnpm-workspace.yaml': "packages:\n  - 'other/*'\n" });
	const nearest = await detect(root, 'pnpm', join(root, 'gap/deeper/newapp'));
	expect(nearest?.root).toBe(join(root, 'gap'));
	expect(nearest?.isMember).toBe(false);
});

test('matches member globs with one-segment, recursive, negated and trailing-slash patterns', async () => {
	const root = await makeWorkspace();
	const isMember = async (path: string) =>
		(await detect(root, 'pnpm', join(root, path)))?.isMember;

	await writeFiles(root, {
		'pnpm-workspace.yaml': [
			'packages:',
			"  - 'packages/*'",
			"  - '!packages/excluded'",
			"  - 'apps/*/'",
			'',
		].join('\n'),
	});

	await expect(isMember('packages/a')).resolves.toBe(true);
	await expect(isMember('packages/deep/b')).resolves.toBe(false);
	await expect(isMember('packages/excluded')).resolves.toBe(false);
	await expect(isMember('apps/c')).resolves.toBe(true);
	await expect(isMember('other')).resolves.toBe(false);

	await writeFiles(root, { 'pnpm-workspace.yaml': "packages:\n  - 'packages/**'\n" });
	await expect(isMember('packages/deep/b')).resolves.toBe(true);
});

test('reads the object form of the workspaces field', async () => {
	const root = await makeWorkspace();
	await writeFiles(root, {
		'package.json': hostManifest({ nohoist: ['**/left-pad'], packages: ['packages/*'] }),
	});

	await expect(
		detect(root, 'npm', join(root, 'packages/newapp')).then((found) => found?.isMember),
	).resolves.toBe(true);
	await expect(
		detect(root, 'npm', join(root, 'nested/newapp')).then((found) => found?.isMember),
	).resolves.toBe(false);
});

test('falls to the safe side for member patterns it cannot claim parity on', async () => {
	const root = await makeWorkspace();
	await writeFiles(root, {
		'package.json': hostManifest(['packages/{a,b}']),
		'pnpm-workspace.yaml': "packages:\n  - 'packages/{a,b}'\n",
	});

	// pnpm is the only manager that reinstalls the host from a non-member
	// directory, so an unmatched pattern makes it install on its own.
	const pnpmVerdict = await detect(root, 'pnpm', join(root, 'packages/a'));
	expect(pnpmVerdict?.uncertain).toBe(true);
	expect(pnpmVerdict?.isMember).toBe(false);

	// Every other manager is already correct when it stays silent.
	const npmVerdict = await detect(root, 'npm', join(root, 'packages/a'));
	expect(npmVerdict?.uncertain).toBe(true);
	expect(npmVerdict?.isMember).toBe(true);
});

test('separates yarn berry from yarn classic by the version in the user agent', async () => {
	const root = await makeWorkspace();
	await writeFiles(root, {
		// Classic reads `workspaces` from a package.json; berry's project root
		// is the nearest ancestor holding a yarn.lock.
		'inner/yarn.lock': '',
		'package.json': hostManifest(['packages/*']),
	});
	const appDir = join(root, 'inner/app');

	const classic = await detect(root, 'yarn', appDir, 'yarn/1.22.22 npm/? node/v24.15.0');
	expect(classic?.flavor).toBe('yarn-classic');
	expect(classic?.root).toBe(root);

	const berry = await detect(root, 'yarn', appDir, 'yarn/4.17.1 npm/? node/v24.15.0');
	expect(berry?.flavor).toBe('yarn-berry');
	expect(berry?.root).toBe(join(root, 'inner'));
	expect(berry?.isMember).toBe(false);

	// An unreadable version falls back to the marker files, and berry's marker
	// is the one whose miss is a hard install failure.
	const unknown = await detect(root, 'yarn', appDir, 'yarn/unknown');
	expect(unknown?.flavor).toBe('yarn-berry');
});

function runtime(
	cwd: string,
	overrides: Partial<Pick<ProgramRuntime, 'env' | 'isTTY' | 'prompts'>> & {
		readonly stdoutWrites?: string[];
		readonly stderrWrites?: string[];
		readonly spawnCalls?: SpawnCall[];
	} = {},
): ProgramRuntime {
	return {
		cwd: () => cwd,
		env: overrides.env ?? { npm_config_user_agent: 'pnpm/10.33.2' },
		fs: {
			async atomicCreateFile(path, contents) {
				try {
					await writeFile(path, contents, { flag: 'wx' });
					return true;
				} catch (error) {
					if ((error as NodeJS.ErrnoException).code === 'EEXIST') return false;
					throw error;
				}
			},
			async atomicWriteFile(path, contents) {
				const temporaryPath = `${String(path)}.test-tmp`;
				await writeFile(temporaryPath, contents);
				await rename(temporaryPath, path);
			},
			async lstat(path) {
				try {
					return await lstat(path);
				} catch (error) {
					if ((error as NodeJS.ErrnoException).code === 'ENOENT') return null;
					throw error;
				}
			},
			async mkdir(path, options) {
				await mkdir(path, options);
			},
			async readDirectory(path) {
				const entries = await readdir(path, { withFileTypes: true });
				return entries.map((entry) => ({
					name: entry.name,
					kind: entry.isDirectory()
						? ('directory' as const)
						: entry.isFile()
							? ('file' as const)
							: entry.isSymbolicLink()
								? ('symlink' as const)
								: ('other' as const),
				}));
			},
			readFile(path) {
				return readFile(path, 'utf-8');
			},
			async stat(path) {
				return await stat(path).catch(() => null);
			},
			async remove(path, options) {
				await rm(path, options);
			},
			async rmdir(path) {
				try {
					await rmdir(path);
				} catch (error) {
					const code = (error as NodeJS.ErrnoException).code;
					if (code !== 'ENOTEMPTY' && code !== 'EEXIST') throw error;
				}
			},
			async writeFile(path, contents) {
				await writeFile(path, contents);
			},
		},
		homeDir: join(cwd, 'fake-home'),
		isTTY: overrides.isTTY ?? false,
		prompts: overrides.prompts,
		stdout: {
			write: (chunk) => {
				overrides.stdoutWrites?.push(String(chunk));
				return true;
			},
		},
		stderr: {
			write: (chunk) => {
				overrides.stderrWrites?.push(String(chunk));
				return true;
			},
		},
		// Records every command the CLI runs so a test can assert the exact
		// argv a package manager would have been handed. `bun install
		// --ignore-workspace` is the one this guards: bun accepts that flag and
		// hoists to the host root anyway, so it would look correct and be wrong.
		spawn: (command, args, options) => {
			overrides.spawnCalls?.push({ args: [...args], command, cwd: options.cwd });
			return { status: 0 };
		},
		async sha256(contents) {
			return createHash('sha256').update(contents).digest('hex');
		},
	};
}

test('--database postgres wires the full-stack starter to Postgres, and no other run writes its files', async () => {
	const root = await makeWorkspace();
	await new CreateProgram().run(
		['db-app', '--starter', 'full-stack', '--database', 'postgres', '--no-install', '--no-git'],
		runtime(root),
	);
	const appRoot = join(root, 'db-app');
	for (const path of [
		'.env.example',
		'.reylo.yaml',
		'api/notes.get.ts',
		'migrations/001_notes.sql',
		'pages/notes.tsrx',
		'server/clock.ts',
		'server/db.ts',
		'server/list-notes.sql',
		'server/migrate.ts',
		'shared/notes.ts',
		'test/notes.test.ts',
		'test/support/with-database.ts',
	]) {
		await expect(exists(join(appRoot, path)), path).resolves.toBe(true);
	}
	const manifest = JSON.parse(await readFile(join(appRoot, 'package.json'), 'utf-8')) as {
		imports: Record<string, string>;
		scripts: Record<string, string>;
		dependencies: Record<string, string>;
		devDependencies: Record<string, string>;
	};
	expect(manifest.imports).toEqual({
		'#components/*': './components/*',
		'#server/*': './server/*',
		'#shared/*': './shared/*',
	});
	expect(manifest.scripts.migrate).toBe('node --env-file-if-exists=.env server/migrate.ts');
	expect(manifest.scripts.typecheck).toContain('node test/support/with-database.ts tsc');
	expect(manifest.scripts.build).toBe('node test/support/with-database.ts vp build');
	expect(Object.keys(manifest.dependencies)).toEqual([
		'@markless/core',
		'@markless/router',
		'postgres',
		'reylo',
		'vite-plus',
	]);
	expect(manifest.devDependencies['@types/node']).toMatch(/^\d+\.\d+\.\d+$/);
	expect(await readFile(join(appRoot, '.env.example'), 'utf-8')).toBe(
		'DATABASE_URL=postgres://localhost:5432/db-app\n',
	);
	expect(await readFile(join(appRoot, '.gitignore'), 'utf-8')).toBe(GITIGNORE);
	const readme = await readFile(join(appRoot, 'README.md'), 'utf-8');
	expect(readme).toContain('## Database');
	expect(readme).toContain('npm run migrate');
	const tsconfig = JSON.parse(await readFile(join(appRoot, 'tsconfig.json'), 'utf-8')) as {
		contentMappers: unknown;
		include: string[];
	};
	expect(tsconfig.contentMappers).toEqual([
		{ package: '@tsrx/content-mapper', extensions: ['.tsrx'] },
		{ package: 'reylo' },
	]);
	expect(tsconfig.include).toContain('server');

	const plain = await makeWorkspace();
	await new CreateProgram().run(
		['plain-app', '--starter', 'full-stack', '--no-install', '--no-git'],
		runtime(plain),
	);
	await expect(exists(join(plain, 'plain-app/server'))).resolves.toBe(false);
	await expect(exists(join(plain, 'plain-app/.env.example'))).resolves.toBe(false);
	await expect(readFile(join(plain, 'plain-app/README.md'), 'utf-8')).resolves.not.toContain(
		'## Database',
	);
});

test('the Postgres tsconfig is the common one plus Reylo and Node types', async () => {
	const read = async (path: string) =>
		JSON.parse(await readFile(new URL(`../templates/${path}`, import.meta.url), 'utf-8')) as {
			contentMappers: unknown[];
			compilerOptions: { types: string[] };
		};
	const common = await read('common/tsconfig.json');
	const postgres = await read('databases/postgres/tsconfig.json');
	expect(postgres).toEqual({
		...common,
		contentMappers: [...common.contentMappers, { package: 'reylo' }],
		compilerOptions: { ...common.compilerOptions, types: [...common.compilerOptions.types, 'node'] },
	});
});

test('--database refuses any starter but full-stack and any format but node', async () => {
	for (const args of [
		['--database', 'postgres'],
		['--starter', 'app', '--database', 'postgres'],
		['--starter', 'full-stack', '--format', 'bun', '--database', 'postgres'],
	]) {
		const root = await makeWorkspace();
		await expect(
			new CreateProgram().run(['db-app', ...args, '--no-install', '--no-git'], runtime(root)),
			args.join(' '),
		).rejects.toThrow('--database works only with --starter full-stack and --format node.');
	}
	const root = await makeWorkspace();
	await expect(
		new CreateProgram().run(['db-app', '--database', 'mysql'], runtime(root)),
	).rejects.toThrow('Unsupported database: mysql. Use postgres.');
});

test('the Postgres vite.config.ts is the common one plus Reylo and the test database setup', async () => {
	const read = (path: string) =>
		readFile(new URL(`../templates/${path}`, import.meta.url), 'utf-8');
	const common = await read('common/vite.config.ts');
	const expected = common
		.replace(
			"import { defineConfig } from 'vite-plus';",
			"import reylo from 'reylo/vite';\nimport { defineConfig } from 'vite-plus';",
		)
		.replace('plugins: [markless(), router()],', 'plugins: [markless(), router(), reylo()],')
		.replace(
			'\t\tpassWithNoTests: true,\n',
			"\t\tglobalSetup: ['test/support/global-setup.ts'],\n\t\tsetupFiles: ['test/support/each-file.ts'],\n",
		);
	expect(await read('databases/postgres/vite.config.ts')).toBe(expected);
});
