import { copyFile, mkdir, mkdtemp, realpath, rm, symlink, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { afterAll, beforeAll, expect, test, vi } from 'vitest';
import { type FixtureDevServer, startFixtureDev } from '../support/fixture-dev.ts';

vi.setConfig({ testTimeout: 60_000, hookTimeout: 60_000 });

let root = '';
let server: FixtureDevServer;

const page = (imported: string, shown: string) =>
	`${imported}\n\nexport default function Page() @{\n\t<main>${shown}</main>\n}\n`;
const files: Record<string, string> = {
	'components/Card.tsui': 'export default function Card() @{\n\t<p>card</p>\n}\n',
	'components/Outer.tsui':
		"import Card from './Crad.tsui';\n\nexport default function Outer() @{\n\t<Card />\n}\n",
	'lib/shout.ts': 'export const shout = (text: string) => text.toUpperCase();\n',
	'lib/look.css': 'p { color: red; }\n',
	'pages/typo.tsui': page("\nimport Card from '../components/Crad.tsui';", '<Card />'),
	'pages/ending.tsui': page("import Card from '../components/Card';", '<Card />'),
	'pages/both.tsui': page("import Card from '../components/Crad';", '<Card />'),
	'pages/folder.tsui': page("import Card from '../component/Card.tsui';", '<Card />'),
	'pages/nothing.tsui': page("import Card from '../components/Zebra.tsui';", '<Card />'),
	'pages/helper.tsui': page("import { shout } from '../lib/shuot.ts';", "{shout('a')}"),
	'pages/sheet.tsui': page("import '../lib/lokk.css';", 'a'),
	'pages/nested.tsui': page("import Outer from '../components/Outer.tsui';", '<Outer />'),
	'pages/words.mdx': "# Hi\n\nimport Card from '../components/Crad.tsui';\n\n<Card />\n",
	'pages/bare.mdx': "# Hi\n\nimport Card from '../components/Card';\n\n<Card />\n",
	'pages/found.tsui': page("import { shout } from '../lib/shout';", "{shout('a')}"),
	'pages/types.tsui': page("import type { Gone } from '../lib/gone.ts';", 'a'),
	'lib/shapes.d.ts': 'export interface Shape { name: string }\n',
	'pages/shapes.tsui': page(
		"import { Shape } from '../lib/shapes';\nconst one: Shape = { name: 'a' };",
		'{one.name}',
	),
	'lib/named.ts': "export const a = 1;\nexport { shout } from './shuot.ts';\n",
	'lib/all.ts': "export const a = 1;\nexport * from './shuot.ts';\n",
	'lib/typed.ts': "export type { Gone } from './gone.ts';\nexport const kept = 'kept';\n",
	'components/Parts.tsui': "export { default as Card } from '../component/Card.tsui';\n",
	'components/Later.ts': "export { default as Card } from './Made.tsui';\n",
	'pages/named.tsui': page("import { shout } from '../lib/named.ts';", "{shout('a')}"),
	'pages/all.tsui': page("import { shout } from '../lib/all.ts';", "{shout('a')}"),
	'pages/parts.tsui': page("import { Card } from '../components/Parts.tsui';", '<Card />'),
	'pages/typed.tsui': page("import { kept } from '../lib/typed.ts';", '{kept}'),
	'pages/made.tsui': page("import { Card } from '../components/Later.ts';", '<Card />'),
	'pages/later.tsui': page("import Later from '../components/Later.tsui';", '<Later />'),
};

beforeAll(async () => {
	root = await realpath(await mkdtemp(join(tmpdir(), 'markless-missing-import-')));
	const packages = resolve(import.meta.dirname, '../../..');
	await mkdir(join(root, 'node_modules/@markless'), { recursive: true });
	for (const [name, target] of [
		['@markless/core', 'core'],
		['@markless/router', 'router'],
		['nitro', 'router/node_modules/nitro'],
	] as const)
		await symlink(join(packages, target), join(root, 'node_modules', name));
	for (const [file, text] of Object.entries(files)) {
		await mkdir(dirname(join(root, file)), { recursive: true });
		await writeFile(join(root, file), text);
	}
	server = await startFixtureDev(root);
});

afterAll(async () => {
	await server?.close();
	if (root) await rm(root, { recursive: true, force: true });
});

const open = async (path: string) => {
	const response = await fetch(`${server.origin}/${path}`);
	return { status: response.status, text: (await response.text()).replaceAll('&quot;', '"') };
};

test.each([
	['typo', 'pages/typo.tsui:2:18', 'Did you mean "../components/Card.tsui"?'],
	[
		'ending',
		'pages/ending.tsui:1:18',
		'Write "../components/Card.tsui": an import of a .tsui file needs the ending.',
	],
	[
		'both',
		'pages/both.tsui:1:18',
		'Did you mean "../components/Card.tsui"? An import of a .tsui file needs the ending.',
	],
	['folder', 'pages/folder.tsui:1:18', 'Did you mean "../components/Card.tsui"?'],
	['nothing', 'pages/nothing.tsui:1:18', 'No file in the project has a name like it.'],
	['helper', 'pages/helper.tsui:1:23', 'Did you mean "../lib/shout.ts"?'],
	['sheet', 'pages/sheet.tsui:1:8', 'Did you mean "../lib/look.css"?'],
	['nested', 'components/Outer.tsui:1:18', 'Did you mean "./Card.tsui"?'],
	['words', 'pages/words.mdx:3:18', 'Did you mean "../components/Card.tsui"?'],
	['bare', 'pages/bare.mdx:3:1', 'needs the ending: write "../components/Card.tsui".'],
	['named', 'lib/named.ts:2:23', 'Did you mean "./shout.ts"?'],
	['all', 'lib/all.ts:2:15', 'Did you mean "./shout.ts"?'],
	['parts', 'components/Parts.tsui:1:33', 'Did you mean "./Card.tsui"?'],
])('the page and the terminal say where %s imports a missing file, and what is near', async (path, place, advice) => {
	const { status, text } = await open(path);
	expect(status).toBe(500);
	for (const shown of [text, server.output()]) {
		expect(shown).toContain(join(root, place));
		expect(shown).toContain(advice);
	}
});

test.each(['found', 'types', 'shapes', 'typed'])('the page %s, with an import that is fine, is served', async (path) => {
	expect((await open(path)).status, server.output()).toBe(200);
});

test('the page works once the missing file is there', async () => {
	expect((await open('later')).text).toContain('../components/Later.tsui" leads to no file');
	const file = join(root, 'components/Later.tsui');
	await copyFile(join(root, 'components/Card.tsui'), file);
	server.added(file);
	await expect.poll(async () => (await open('later')).text).toContain('<p>card</p>');
});

test('the page works once the missing file of a re-export is there', async () => {
	expect((await open('made')).text).toContain(`${join(root, 'components/Later.ts')}:1:33`);
	const file = join(root, 'components/Made.tsui');
	await copyFile(join(root, 'components/Card.tsui'), file);
	server.added(file);
	await expect.poll(async () => (await open('made')).text).toContain('<p>card</p>');
});
