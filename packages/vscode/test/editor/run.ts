// Installs the .vsix into a VS Code of its own and runs checks.ts there: node test/editor/run.ts
// With --types it adds Microsoft's TypeScript 7 extension, which reads the files through @markless/compiler; --without leaves TSUI out.
import { spawnSync } from 'node:child_process';
import {
	cpSync,
	mkdirSync,
	mkdtempSync,
	readdirSync,
	readFileSync,
	rmSync,
	symlinkSync,
	writeFileSync,
} from 'node:fs';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import {
	downloadAndUnzipVSCode,
	resolveCliArgsFromVSCodeExecutablePath,
} from '@vscode/test-electron';
import { build } from 'esbuild';
import { _electron } from 'playwright-core';
import manifest from '../../package.json' with { type: 'json' };

const here = import.meta.dirname;
const root = resolve(here, '../..');
const types = process.argv.includes('--types');
const home = mkdtempSync(join(tmpdir(), 'tsui-'));
try {
	const vscodeExecutablePath = await downloadAndUnzipVSCode({
		version: process.env.VSCODE_VERSION ?? 'stable',
		cachePath: join(root, '.vscode-test'),
	});
	const [cli, ...cliArgs] = resolveCliArgsFromVSCodeExecutablePath(vscodeExecutablePath);
	const folders = ['--user-data-dir', join(home, 'u'), '--extensions-dir', join(home, 'x')];
	const extensions = [
		...(process.argv.includes('--without')
			? []
			: [join(root, `tsui-${manifest.version}.vsix`)]),
		...(types ? ['TypeScriptTeam.native-preview'] : []),
	];
	for (const extension of extensions) {
		const installed = spawnSync(
			cli!,
			[...cliArgs, ...folders, '--install-extension', extension],
			{ encoding: 'utf8' },
		);
		console.log(installed.stdout.trim());
		if (installed.status) throw new Error(installed.stderr);
	}
	let workspace = join(here, 'fixture');
	if (types) {
		workspace = join(home, 'w');
		cpSync(join(here, 'typescript'), workspace, { recursive: true });
		cpSync(join(here, 'fixture/Card.tsui'), join(workspace, 'src/Card.tsui'));
		mkdirSync(join(workspace, 'node_modules/@markless'), { recursive: true });
		symlinkSync(
			join(root, '../compiler'),
			join(workspace, 'node_modules/@markless/compiler'),
			'junction',
		);
		mkdirSync(join(home, 'u/User'), { recursive: true });
		writeFileSync(
			join(home, 'u/User/settings.json'),
			JSON.stringify({
				'js/ts.experimental.useTsgo': true,
				'js/ts.contentMappers.enabled': true,
			}),
		);
	}
	const inserted = join(home, 'inserted');
	mkdirSync(inserted);
	const tests = join(home, 'checks.cjs');
	await build({
		entryPoints: [join(here, 'checks.ts')],
		bundle: true,
		platform: 'node',
		format: 'cjs',
		external: ['vscode'],
		define: {
			'process.env.TSUI_TYPES': JSON.stringify(types ? '1' : ''),
			'process.env.TSUI_INSERTED': JSON.stringify(inserted),
			'process.env.TSUI_RESULTS': JSON.stringify(join(home, 'results.txt')),
			'import.meta.dirname': JSON.stringify(here),
		},
		outfile: tests,
		logLevel: 'error',
	});
	// Playwright starts it, because a window without the system's focus takes no typed keys.
	const app = await _electron.launch({
		executablePath: vscodeExecutablePath,
		args: [
			workspace,
			...folders,
			`--extensionDevelopmentPath=${join(here, 'harness')}`,
			`--extensionTestsPath=${tests}`,
			'--disable-workspace-trust',
			'--skip-welcome',
			'--skip-release-notes',
			'--no-sandbox',
		],
		env: Object.fromEntries(
			Object.entries(process.env).filter(([name]) => !/^(ELECTRON|VSCODE)_/.test(name)),
		) as Record<string, string>,
	});
	const child = app.process();
	const exit = new Promise<number>((done) => child.on('exit', (code) => done(code ?? 1)));
	const page = await app.firstWindow();
	await (
		await page.context().newCDPSession(page)
	).send('Emulation.setFocusEmulationEnabled', { enabled: true });
	process.exitCode = await exit;
	console.log(readFileSync(join(home, 'results.txt'), 'utf8'));
	const files = readdirSync(inserted);
	if (!types && files.length) {
		// The parser Markless reads these files with.
		const compiler = createRequire(join(root, '../compiler/package.json'));
		const { parse } = await import(pathToFileURL(compiler.resolve('@markless/yuku')).href);
		for (const file of files) {
			const { diagnostics } = parse(readFileSync(join(inserted, file), 'utf8'));
			if (diagnostics.length) process.exitCode = 1;
			console.log(
				diagnostics.length
					? `FAILED ${file}: ${diagnostics[0].message}`
					: `ok ${file} parses`,
			);
		}
	}
} finally {
	rmSync(home, { recursive: true, force: true });
}
