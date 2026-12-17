import { cp, mkdir, mkdtemp, readFile, rm, symlink, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'pathe';
import { afterAll, expect, test } from 'vitest';
import { newlyShipped, type SourceReach } from '../../../bundler/src/build/source-reach.ts';
import { buildFixture } from '../support/fixture-build.ts';

// The build records, per app source file, which page's browser code, which API route and which server render reach it.

const packagesRoot = resolve(import.meta.dirname, '../../..');
const roots: string[] = [];

const page = (
	handlerImports: string,
	handlerBody: string,
) => `import { state } from '@markless/core';
${handlerImports}

export default function Home() @{
	let shown = state('');

	<main>
		<button type="button" onClick={() => (shown = ${handlerBody})}>Show</button>
		<output>{shown}</output>
	</main>
}
`;

const appFiles = {
	'lib/format.ts': `export function money(cents: number): string {\n\treturn '$' + (cents / 100).toFixed(2);\n}\n`,
	'lib/price.ts': `import { money } from './format.ts';\n\nexport function quote(count: number): string {\n\treturn money(count * 1250);\n}\n`,
	'api/total.get.ts': `import { quote } from '../lib/price.ts';\n\nexport default function total() {\n\treturn Response.json({ total: quote(3) });\n}\n`,
};

async function buildApp(files: Record<string, string>): Promise<SourceReach> {
	const root = await mkdtemp(join(tmpdir(), 'markless-source-reach-'));
	roots.push(root);
	for (const [file, source] of Object.entries(files)) {
		await mkdir(dirname(join(root, file)), { recursive: true });
		await writeFile(join(root, file), source);
	}
	await cp(
		resolve(import.meta.dirname, '../fixtures/api-page-app/document.tsrx'),
		join(root, 'document.tsrx'),
	);
	await mkdir(join(root, 'node_modules/@markless'), { recursive: true });
	for (const pkg of ['core', 'router'])
		await symlink(join(packagesRoot, pkg), join(root, 'node_modules/@markless', pkg), 'dir');
	await symlink(
		resolve(packagesRoot, 'router/node_modules/nitro'),
		join(root, 'node_modules/nitro'),
		'dir',
	);
	await buildFixture({ root });
	return JSON.parse(
		await readFile(join(root, '.output/markless/build/source-reach.json'), 'utf8'),
	) as SourceReach;
}

afterAll(async () => {
	await Promise.all(roots.map((root) => rm(root, { recursive: true, force: true })));
});

test(
	'a file a click handler imports is browser code; one only an API route imports is not',
	{ timeout: 240_000 },
	async () => {
		const before = await buildApp({
			...appFiles,
			'pages/index.tsrx': page(`import { money } from '../lib/format.ts';`, 'money(500)'),
		});
		expect(before.modules['lib/format.ts']).toEqual({
			browser: {
				pages: ['pages/index.tsrx'],
				via: ['pages/index.tsrx: click handler'],
				chain: ['pages/index.tsrx (click handler)', 'lib/format.ts'],
			},
			api: ['api/total.get.ts'],
		});
		expect(before.modules['lib/price.ts']).toEqual({ api: ['api/total.get.ts'] });
		expect(before.modules['api/total.get.ts']).toEqual({ api: ['api/total.get.ts'] });
		expect(before.modules['document.tsrx']).toEqual({ render: ['document.tsrx'] });

		const after = await buildApp({
			...appFiles,
			'pages/index.tsrx': page(`import { quote } from '../lib/price.ts';`, 'quote(2)'),
		});
		expect(newlyShipped(before, after)).toEqual([
			{
				file: 'lib/price.ts',
				chain: ['pages/index.tsrx (click handler)', 'lib/price.ts'],
				pages: ['pages/index.tsrx'],
				via: ['pages/index.tsrx: click handler'],
				before: { api: ['api/total.get.ts'], render: [], needsServer: false },
			},
		]);
		expect(newlyShipped(before, after, { onlyNeedsServer: true })).toEqual([]);
	},
);
