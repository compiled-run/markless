import { mkdir, mkdtemp, realpath, rm, symlink, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { afterAll, beforeAll, expect, test } from 'vitest';
import { buildFixture } from '../../router/test/support/fixture-build.ts';

const packages = resolve(import.meta.dirname, '../..');
const files = {
	'package.json': '{ "name": "failed-build", "type": "module" }',
	// The check that ends a wait nothing else ends runs on an interval, which never comes round here.
	'vite.config.ts': `import { markless } from '@markless/bundler/vite';
const every = globalThis.setInterval;
globalThis.setInterval = ((run: () => void) => every(run, 2 ** 30)) as typeof setInterval;
export default { plugins: [markless({ executionLog: 'never' })] };
`,
	'index.html': '<div id="app"></div><script type="module" src="/src/main.ts"></script>',
	'src/main.ts': `import { render } from '@markless/core';
import { App } from './app.tsui';
import './side.ts';
await render(App, { target: document.querySelector('#app')! });
`,
	// Beside the app: a fault in the entry itself ends the build before the runtime is read, so nothing waits.
	'src/side.ts': 'export {};\n',
	'src/app.tsui': `export function App() @{
	<p>app</p>
}
`,
};
const faults = {
	'a component that does not compile': [
		{ 'src/app.tsui': files['src/app.tsui'].replace('<p>', 'let broken = ;\n\t<p>') },
		'MARKLESS_PARSE_ERROR',
	],
	'an import of a missing file': [{ 'src/side.ts': "import './gone.ts';\n" }, './gone.ts'],
	'an import of a missing package': [
		{ 'src/side.ts': "import 'gone-package';\n" },
		'gone-package',
	],
} as const;
type Fault = keyof typeof faults;
const names = Object.keys(faults) as Fault[];
const roots: string[] = [];
const failures = new Map<Fault, unknown>();

// Builds a whole app for each fault.
beforeAll(async () => {
	for (const name of names) {
		const root = await realpath(await mkdtemp(join(tmpdir(), 'markless-failed-build-')));
		roots.push(root);
		for (const [file, source] of Object.entries({ ...files, ...faults[name][0] })) {
			await mkdir(dirname(join(root, file)), { recursive: true });
			await writeFile(join(root, file), source);
		}
		await mkdir(join(root, 'node_modules/@markless'), { recursive: true });
		for (const pkg of ['bundler', 'core'])
			await symlink(join(packages, pkg), join(root, 'node_modules/@markless', pkg), 'dir');
		const build = buildFixture({
			root,
			configFile: join(root, 'vite.config.ts'),
			build: { write: false },
			stallMs: 60_000,
		});
		failures.set(
			name,
			await build.then(
				() => undefined,
				(error: unknown) => error,
			),
		);
	}
}, 240_000);

afterAll(async () => {
	for (const root of roots) await rm(root, { recursive: true, force: true });
});

test.each(names)(
	'a build with %s ends with that error, without waiting for the graph to go quiet',
	(name) => {
		expect(String(failures.get(name))).toContain(faults[name][1]);
		expect(String(failures.get(name))).not.toContain('stalled');
	},
);
