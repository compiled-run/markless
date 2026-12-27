import { mkdir, mkdtemp, realpath, rm, symlink, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'pathe';
import { afterAll, beforeAll, expect, test, vi } from 'vitest';
import { startFixtureDev, type FixtureDevServer } from '../support/fixture-dev.ts';

vi.setConfig({ testTimeout: 60_000, hookTimeout: 60_000 });

const packagesRoot = resolve(import.meta.dirname, '../../..');
const answers = (text: string) => `export default () => '${text}';\n`;
const undefinedAnswer = 'export default () => undefined;\n';
let root = '';
let dev: FixtureDevServer;

const save = async (file: string, source: string) => {
	await mkdir(dirname(join(root, file)), { recursive: true });
	await writeFile(join(root, file), source);
	dev?.changed(join(root, file));
};
const get = async (path: string) => {
	const response = await fetch(dev.origin + path);
	return `${response.status} ${await response.text()}`;
};

beforeAll(async () => {
	root = await realpath(await mkdtemp(join(tmpdir(), 'markless-request-file-saves-')));
	await save(
		'pages/index.tsui',
		'export default function Page() @{\n\t<main>\n\t\t<h1>Home</h1>\n\t</main>\n}\n',
	);
	await save('api/notes.ts', answers('notes'));
	await save('api/passed-on.ts', "export { default } from '../lib/answer.ts';\n");
	await save('lib/answer.ts', answers('passed on'));
	await save('middleware/first.ts', undefinedAnswer);
	await mkdir(join(root, 'node_modules/@markless'), { recursive: true });
	for (const pkg of ['core', 'router'])
		await symlink(join(packagesRoot, pkg), join(root, 'node_modules/@markless', pkg), 'dir');
	await symlink(
		resolve(packagesRoot, 'router/node_modules/nitro'),
		join(root, 'node_modules/nitro'),
		'dir',
	);
	dev = await startFixtureDev(root);
});

afterAll(async () => {
	await dev?.close();
	await rm(root, { recursive: true, force: true });
});

const named = (name: string) => `export function ${name}() {\n\treturn 'notes';\n}\n`;
const mustExport = (file: string) => [
	`${file} must default export a function`,
	'Write `export default function handler(http)',
];

test.each([
	[
		'an endpoint without a default export',
		'api/notes.ts',
		'/api/notes',
		answers('notes'),
		named('notes'),
		mustExport('api/notes.ts'),
	],
	[
		'an endpoint that exports GET',
		'api/notes.ts',
		'/api/notes',
		answers('notes'),
		named('GET'),
		['api/notes.ts: Do not export GET'],
	],
	[
		'an endpoint whose handler lost its default export',
		'lib/answer.ts',
		'/api/passed-on',
		answers('passed on'),
		named('answer'),
		mustExport('api/passed-on.ts'),
	],
	[
		'middleware without a default export',
		'middleware/first.ts',
		'/api/notes',
		undefinedAnswer,
		named('first'),
		mustExport('middleware/first.ts'),
	],
])(
	'dev server: a save that leaves %s says what to write, until it is repaired',
	async (_, file, path, good, bad, messages) => {
		expect(await get(path)).toMatch(/^200/);
		await save(file, bad);
		await expect.poll(() => get(path), { timeout: 20_000 }).toMatch(/^500/);
		const failed = await get(path);
		for (const message of messages) {
			expect(failed).toContain(message);
			expect(dev.output()).toContain(message);
		}
		await save(file, good);
		await expect.poll(() => get(path), { timeout: 20_000 }).toMatch(/^200/);
	},
);
