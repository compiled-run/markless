import { mkdir, mkdtemp, realpath, rm, symlink, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { afterAll, beforeAll, expect, test } from 'vitest';
import { buildFixture } from '../../router/test/support/fixture-build.ts';

const packages = resolve(import.meta.dirname, '../..');
const files = {
	'package.json': '{ "name": "failed-compile", "type": "module" }',
	// The check that ends a wait nothing else ends runs on an interval, which never comes round here.
	'vite.config.ts': `import { markless } from '@markless/bundler/vite';
const every = globalThis.setInterval;
globalThis.setInterval = ((run: () => void) => every(run, 2 ** 30)) as typeof setInterval;
export default { plugins: [markless({ executionLog: 'never' })] };
`,
	'index.html': '<div id="app"></div><script type="module" src="/src/main.ts"></script>',
	'src/main.ts': `import { render } from '@markless/core';
import { App } from './app.tsui';
await render(App, { target: document.querySelector('#app')! });
`,
	'src/app.tsui': `export function App() @{
	let broken = ;
	<p>app</p>
}
`,
};
let root = '';
let failure: unknown;

// Builds a whole app.
beforeAll(async () => {
	root = await realpath(await mkdtemp(join(tmpdir(), 'markless-failed-compile-')));
	for (const [file, source] of Object.entries(files)) {
		await mkdir(dirname(join(root, file)), { recursive: true });
		await writeFile(join(root, file), source);
	}
	await mkdir(join(root, 'node_modules/@markless'), { recursive: true });
	for (const name of ['bundler', 'core'])
		await symlink(join(packages, name), join(root, 'node_modules/@markless', name), 'dir');
	failure = await buildFixture({
		root,
		configFile: join(root, 'vite.config.ts'),
		build: { write: false },
		stallMs: 60_000,
	}).then(
		() => undefined,
		(error: unknown) => error,
	);
}, 240_000);

afterAll(async () => {
	if (root) await rm(root, { recursive: true, force: true });
});

test('a build whose component does not compile ends with that error, without waiting for the graph to go quiet', () => {
	expect(String(failure)).toContain('MARKLESS_PARSE_ERROR');
	expect(String(failure)).toContain('src/app.tsui:2:');
});
