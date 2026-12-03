import { mkdir, mkdtemp, rm, symlink, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'pathe';
import { afterEach, expect, test, vi } from 'vitest';
import { buildFixture } from '../support/fixture-build.ts';

// An app that declares its shared() definition in a .ts file fails its build by name.

vi.setConfig({ testTimeout: 240_000 });

const packagesRoot = resolve(import.meta.dirname, '../../..');
let root = '';

afterEach(async () => {
	if (root) await rm(root, { recursive: true, force: true });
	root = '';
});

test('a shared() definition in account.ts fails the build, naming it and the .tsrx to use', async () => {
	root = await mkdtemp(join(tmpdir(), 'markless-shared-in-script-'));
	const files = {
		'document.tsrx': `import type { Children } from '@markless/core';
import { Html } from '@markless/router';

export default function Document({ children }: { readonly children?: Children }) @{
	<Html>
		<head>
			<meta charset="utf-8" />
		</head>
		<body>{children}</body>
	</Html>
}
`,
		'components/account.ts': `import { shared, state } from '@markless/core';

export const accountState = shared(() => {
	const user = state({ name: 'ada' });
	return { ...user };
});
`,
		'pages/index.tsrx': `import { accountState } from '../components/account.ts';

export default function Home() @{
	const account = accountState();
	<main><p>{account.name}</p></main>
}
`,
	};
	for (const [file, source] of Object.entries(files)) {
		await mkdir(dirname(join(root, file)), { recursive: true });
		await writeFile(join(root, file), source);
	}
	await mkdir(join(root, 'node_modules/@markless'), { recursive: true });
	for (const pkg of ['core', 'router'])
		await symlink(join(packagesRoot, pkg), join(root, 'node_modules/@markless', pkg), 'dir');
	await symlink(resolve(packagesRoot, 'router/node_modules/nitro'), join(root, 'node_modules/nitro'), 'dir');

	await expect(buildFixture({ root })).rejects.toThrow(
		/MARKLESS_SHARED_DEFINITION_IN_SCRIPT: "accountState" is a shared\(\) definition in .*components\/account\.ts/,
	);
});
