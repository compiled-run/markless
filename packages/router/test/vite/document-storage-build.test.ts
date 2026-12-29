import { mkdir, mkdtemp, rm, symlink, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'pathe';
import { afterAll, expect, test } from 'vitest';
import { buildFixtureOutput } from '../support/fixture-build.ts';

const packagesRoot = resolve(import.meta.dirname, '../../..');
const files: Record<string, string> = {
	'document.tsui': `import { storage, type Children } from '@markless/core';
import { Html } from '@markless/router';

export default function Document({ children }: { readonly children?: Children }) @{
	let theme = storage('site-theme', 'light');
	<Html class={theme}>
		<head></head>
		<body>{children}</body>
	</Html>
}
`,
	'pages/index.tsui': 'export default function Home() @{ <main>Home</main> }\n',
};

let root = '';
afterAll(() => rm(root, { recursive: true, force: true }));

test('a build whose document calls storage() says once that every page will answer 500, and still builds', async () => {
	root = await mkdtemp(join(tmpdir(), 'markless-document-storage-'));
	await mkdir(join(root, 'node_modules/@markless'), { recursive: true });
	for (const name of ['core', 'router'])
		await symlink(join(packagesRoot, name), join(root, 'node_modules/@markless', name), 'dir');
	for (const [file, text] of Object.entries(files)) {
		await mkdir(dirname(join(root, file)), { recursive: true });
		await writeFile(join(root, file), text);
	}
	const printed = await buildFixtureOutput({ root, logLevel: 'warn' });
	expect(
		printed.split('MARKLESS_ROUTER_DOCUMENT_STORAGE_UNSUPPORTED document.tsui:5:14: '),
	).toHaveLength(2);
	expect(printed).toContain(':root:has(.theme.dark)');
}, 180_000);
