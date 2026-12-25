import { spawnSync } from 'node:child_process';
import { mkdir, mkdtemp, realpath, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { afterEach, expect, test } from 'vitest';
import { marklessSourceAliases } from './helpers.ts';

const repoRoot = resolve(import.meta.dirname, '../../..');
const cleanupRoots: string[] = [];
afterEach(async () => {
	await Promise.all(
		cleanupRoots.splice(0).map((path) => rm(path, { force: true, recursive: true })),
	);
});

const FILES = {
	'index.html': '<html><body><div id="app"></div><script type="module" src="/src/main.ts"></script></body></html>',
	'src/main.ts':
		"import { render } from '@markless/core';\nimport { App } from './root.tsrx';\nawait render(App, { target: document.querySelector('#app')! });\n",
	'src/root.tsrx': `import { state } from '@markless/core';

export function App() @{
	let rows = state(['a', 'b']);
	<main>
		@for (const row of rows; index i; key i) {
			<p>{row}</p>
		}
		<button onClick={() => rows.push('z')}>add</button>
	</main>
}
`,
};

// The client build runs in its own process here, which prints to the same terminal.
test('a warning the client build printed in its own process is not printed again by the server build', { timeout: 120_000 }, async () => {
	const root = await realpath(await mkdtemp(join(tmpdir(), 'markless-warnings-own-process-')));
	cleanupRoots.push(root);
	await mkdir(join(root, 'src'));
	for (const [file, text] of Object.entries(FILES)) await writeFile(join(root, file), text);
	const plugin = JSON.stringify(resolve(import.meta.dirname, '../src/vite/index.ts'));
	const aliases = `[${marklessSourceAliases(repoRoot)
		.map(({ find, replacement }) => `{ find: ${typeof find === 'string' ? `/^${find.replaceAll('/', '\\/')}$/` : String(find)}, replacement: ${JSON.stringify(replacement)} }`)
		.join(', ')}]`;
	await writeFile(
		join(root, 'vite.config.mts'),
		`import { markless } from ${plugin};
export default {
	logLevel: 'warn',
	plugins: [
		markless({ executionLog: 'never' }),
		{ name: 'say-process', buildStart() { console.log('building ' + this.environment.name + ' in ' + process.pid); } },
	],
	resolve: { alias: ${aliases} },
	environments: { ssr: { build: { outDir: 'dist/server', rolldownOptions: { input: './src/root.tsrx' } } } },
	builder: {},
};
`,
	);
	const script = join(root, 'build.mjs');
	await writeFile(
		script,
		`import { createBuilder } from ${JSON.stringify(import.meta.resolve('vite'))};
const builder = await createBuilder({ root: ${JSON.stringify(root)}, configFile: ${JSON.stringify(join(root, 'vite.config.mts'))} });
await builder.buildApp();
`,
	);
	const { stdout, stderr, status } = spawnSync(process.execPath, [script], { cwd: root, encoding: 'utf8' });
	const output = stdout + stderr;
	expect(status, output).toBe(0);
	const processes = new Set([...output.matchAll(/building \w+ in (\d+)/g)].map((match) => match[1]));
	expect(processes.size, output).toBe(2);
	expect(output.split('MARKLESS_REPEAT_KEY_IS_INDEX src/root.tsrx:6:'), output).toHaveLength(2);
});
