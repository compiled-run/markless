import { mkdir, mkdtemp, rm, symlink, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'pathe';
import { afterAll, expect, test, vi } from 'vitest';
import { buildFixture } from '../support/fixture-build.ts';

// The sheet also uses a @markless/ui family, so its compile links that barrel too and must keep its own .tsrx imports.
vi.setConfig({ testTimeout: 120_000 });

const packagesRoot = resolve(import.meta.dirname, '../../..');
const roots: string[] = [];

const files: Record<string, string> = {
	'package.json': JSON.stringify({
		name: 'shared-sibling-import-app',
		type: 'module',
		imports: { '#components/*': './components/*' },
	}),
	'document.tsrx': `import type { Children } from '@markless/core';
import { Html } from '@markless/router';
export default function Document({ children }: { readonly children?: Children }) @{
	<Html>
		<head><meta charset="utf-8" /></head>
		<body>{children}</body>
	</Html>
}
`,
	'components/list-rows.tsrx': `import { element, shared } from '@markless/core';
export const listRows = shared(() => {
	const rows = element<HTMLAnchorElement[]>();
	return { rows };
}, { scope: 'app' });
`,
	'components/queue.tsrx': `import { listRows } from './list-rows.tsrx';
export default function Queue({ items }: { readonly items: string[] }) @{
	const list = listRows();
	<ul>
		@for (const item of items; key item) {
			<li><a el={list.rows} href={'/' + item}>{item}</a></li>
		}
	</ul>
}
`,
	'vite.config.ts': `import { markless } from '@markless/core/vite';
import { router } from '@markless/router/vite';
import { ui } from '@markless/ui/vite';

export default { plugins: [ui(), markless(), router()] };
`,
	'components/sheet.tsrx': `import { modal } from '@markless/ui';
import { listRows } from './list-rows.tsrx';
export default function Sheet({ label }: { readonly label: string }) @{
	const list = listRows();
	<modal.root open={true}>
		<modal.content aria-label={label}>
			<a el={list.rows} href="/sheet">{label}</a>
		</modal.content>
	</modal.root>
}
`,
	'pages/index.tsrx': `import Queue from '#components/queue.tsrx';
import Sheet from '#components/sheet.tsrx';
export default function Page() @{
	<main>
		<Queue items={['a', 'b']} />
		<Sheet label="Sheet" />
	</main>
}
`,
};

afterAll(async () => {
	for (const root of roots) await rm(root, { recursive: true, force: true });
});

test('a component using a @markless/ui family calls a shared() its sibling .tsrx exports, and the app builds', async () => {
	const root = await mkdtemp(join(tmpdir(), 'markless-shared-sibling-'));
	roots.push(root);
	for (const [name, source] of Object.entries(files)) {
		await mkdir(dirname(join(root, name)), { recursive: true });
		await writeFile(join(root, name), source);
	}
	await mkdir(join(root, 'node_modules/@markless'), { recursive: true });
	for (const pkg of ['core', 'router'])
		await symlink(join(packagesRoot, pkg), join(root, 'node_modules/@markless', pkg), 'dir');
	await symlink(join(packagesRoot, 'headless/components'), join(root, 'node_modules/@markless/ui'), 'dir');
	await symlink(resolve(packagesRoot, 'router/node_modules/nitro'), join(root, 'node_modules/nitro'), 'dir');
	await expect(buildFixture({ root, configFile: join(root, 'vite.config.ts') })).resolves.toBeUndefined();
});
