import { mkdir, mkdtemp, realpath, rm, symlink, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { fileURLToPath } from 'node:url';
import { join } from 'pathe';
import { expect, test } from 'vitest';
import {
	buildFixture,
	waitForBuildSlotBeforeEachTest,
} from '../../router/test/support/fixture-build.ts';

const packagesRoot = fileURLToPath(new URL('../../', import.meta.url));

waitForBuildSlotBeforeEachTest();

// A licence header such as TinyEXR's `// ////…` once made the build test each module for re-exports with a regular expression that backtracked for hours.
test(
	'a JavaScript module opening with a comment line of many slashes builds in normal time',
	{ timeout: 120_000 },
	async () => {
		const root = await realpath(await mkdtemp(join(tmpdir(), 'markless-slash-comment-')));
		try {
			await mkdir(join(root, 'pages'), { recursive: true });
			await mkdir(join(root, 'libs'), { recursive: true });
			await mkdir(join(root, 'node_modules/@markless'), { recursive: true });
			for (const pkg of ['core', 'router'])
				await symlink(
					join(packagesRoot, pkg),
					join(root, 'node_modules/@markless', pkg),
					'dir',
				);
			await writeFile(join(root, 'package.json'), '{"name":"slash-comment","type":"module"}');
			await writeFile(
				join(root, 'libs/licensed.js'),
				`// ${'/'.repeat(120)}\nimport { twice } from './dep.js';\nexport const label = (value) => String(twice(value));\n`,
			);
			await writeFile(join(root, 'libs/dep.js'), 'export const twice = (n) => n * 2;\n');
			await writeFile(
				join(root, 'pages/index.tsrx'),
				`import { state } from '@markless/core';\nimport { label } from '../libs/licensed.js';\n\nexport default function Page() @{\n\tlet count = state(0);\n\t<button type="button" onClick={() => (count = count + 1)}>{label(count)}</button>\n}\n`,
			);
			const started = performance.now();
			await buildFixture({ root, stallMs: 60_000 });
			expect(performance.now() - started).toBeLessThan(60_000);
		} finally {
			await rm(root, { recursive: true, force: true });
		}
	},
);
