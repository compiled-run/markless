import { mkdir, mkdtemp, rm, symlink, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'pathe';
import { afterEach, expect, test, vi } from 'vitest';
import { buildFixture } from '../support/fixture-build.ts';

// A handler that imports a non-component export of a .tsrx file fails the build by name, not with a missing export.

vi.setConfig({ testTimeout: 240_000 });

const packagesRoot = resolve(import.meta.dirname, '../../..');
let root = '';

afterEach(async () => {
	if (root) await rm(root, { recursive: true, force: true });
	root = '';
});

test('a handler importing authClient from account.tsrx fails the build, pointing to a .ts file', async () => {
	root = await mkdtemp(join(tmpdir(), 'markless-tsrx-export-in-browser-'));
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
		'components/account.tsrx': `import { shared, state } from '@markless/core';

export const authClient = { signOut() { return 'out'; } };
export const accountState = shared(() => {
	const user = state({ name: 'ada' });
	return { ...user };
});
`,
		'pages/index.tsrx': `import { accountState, authClient } from '../components/account.tsrx';

export default function Home() @{
	const account = accountState();
	<main><button onClick={() => { account.name = authClient.signOut(); }}>{account.name}</button></main>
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
		/MARKLESS_TSRX_EXPORT_NOT_IN_BROWSER: .*imports "authClient" from \.\.\/components\/account\.tsrx/,
	);
});

test('a page reading a constant from account.tsrx in markup fails the build by name', async () => {
	root = await mkdtemp(join(tmpdir(), 'markless-tsrx-export-in-browser-'));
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
		'components/account.tsrx': `import { shared, state } from '@markless/core';

export const LABEL = 'shown';
export const accountState = shared(() => {
	const user = state({ name: 'ada' });
	return { ...user };
});
`,
		'pages/index.tsrx': `import { LABEL } from '../components/account.tsrx';

export default function Home() @{
	<main><p>{LABEL}</p></main>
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
		/MARKLESS_TSRX_EXPORT_NOT_IN_BROWSER: .*imports "LABEL" from \.\.\/components\/account\.tsrx/,
	);
});
