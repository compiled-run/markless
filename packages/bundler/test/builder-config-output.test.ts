import { execFile } from 'node:child_process';
import {
	mkdirSync,
	mkdtempSync,
	readdirSync,
	readFileSync,
	realpathSync,
	rmSync,
	symlinkSync,
	writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { promisify } from 'node:util';
import { dirname, join, relative, resolve } from 'pathe';
import { afterAll, expect, test } from 'vitest';
import { withBuildSlot } from '../../router/test/support/fixture-build.ts';

const repoRoot = resolve(import.meta.dirname, '../../..');
const viteCli = join(repoRoot, 'node_modules/vite/dist/vite/node/cli.js');
const root = realpathSync(mkdtempSync(join(tmpdir(), 'markless-builder-config-')));
afterAll(() => rmSync(root, { recursive: true, force: true }));

const FILES = {
	'package.json': '{ "name": "app", "type": "module" }',
	'index.html': '<div id="app"></div><script type="module" src="/main.ts"></script>',
	'main.ts': `import { render } from '@markless/core';
import Page from './page.tsui';
render(Page, document.getElementById('app')!);
`,
	'total.ts': `export function total(seed: number) {
	let sum = 0;
	for (let step = 0; step < 3_000_000; step++) sum = (sum + ((step * seed) % 97)) % 1_000_003;
	return { seed, sum };
}
`,
	'page.tsui': `import { state } from '@markless/core';
import { total } from './total.ts';

export default function Page() @{
	const answer = total(7);
	let open = state(false);
	<main>
		<h1>{answer.sum}</h1>
		<button onClick={() => (open = !open)}>more</button>
		@if (open) { <p>open</p> }
	</main>
}
`,
};
for (const [file, text] of Object.entries(FILES)) writeFileSync(join(root, file), text);
const linkedCore = join(root, 'node_modules/@markless/core');
mkdirSync(dirname(linkedCore), { recursive: true });
symlinkSync(join(repoRoot, 'packages/core'), linkedCore);

async function builtFiles(
	name: string,
	options: string,
	builder: string,
): Promise<Record<string, string>> {
	const config = join(root, `${name}.config.ts`);
	const outDir = join(root, 'out', name);
	writeFileSync(
		config,
		`import { markless } from '@markless/core/vite';
export default { plugins: [markless(${options})], ${builder} build: { outDir: ${JSON.stringify(outDir)} } };
`,
	);
	await withBuildSlot(() =>
		promisify(execFile)(process.execPath, [viteCli, 'build', '--config', config], {
			cwd: root,
		}),
	);
	return Object.fromEntries(
		readdirSync(outDir, { recursive: true, withFileTypes: true })
			.filter((entry) => entry.isFile())
			.map((entry) => join(entry.parentPath, entry.name))
			.map((file) => [relative(outDir, file), readFileSync(file, 'utf8')]),
	);
}

// With `builder` set, Vite reads the config file again for each environment, so markless() makes a second set of plugins.
test.each([
	['packed', '{}'],
	['unpacked', '{ packing: false }'],
])(
	'a config file with builder: {} builds the same files as one without it, %s',
	{ timeout: 120_000 },
	async (name, options) => {
		const plain = await builtFiles(`${name}-plain`, options, '');
		const code = Object.values(plain).join('\n');
		expect(code).toContain('more</button>');
		expect(code, 'total() ran at build time, so its loop is not in the page').not.toContain(
			'1000003',
		);
		expect(await builtFiles(`${name}-builder`, options, 'builder: {},')).toEqual(plain);
	},
);
