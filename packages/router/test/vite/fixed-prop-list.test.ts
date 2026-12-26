import { cp, mkdir, mkdtemp, readFile, rm, symlink, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve } from 'pathe';
import { afterAll, beforeAll, expect, test } from 'vitest';
import { buildFixture } from '../support/fixture-build.ts';

// A list drawn from a prop whose caller passes a constant never gets a new row, so its page must not load the code that builds one.

const packagesRoot = resolve(import.meta.dirname, '../../..');
const ROW_BUILDERS = ['web/fns/row-component-mint', 'web/fns/ssr'];
let root = '';

const menu = (name: string) => `import { state } from '@markless/core';

type Card = { readonly id: string; readonly label: string };

function CardLink({ card }: { readonly card: Card }) @{
	<a href="#">{card.label}</a>
}

export default function ${name}({ panel }: { readonly panel: { readonly cards: readonly Card[] } }) @{
	let open = state(false);
	<nav>
		<button onClick={() => { open = !open; }}>{open ? 'close' : 'open'}</button>
		@for (const card of panel.cards; key card.id) {
			<CardLink card={card} />
		}
	</nav>
}
`;

const fixedPage = `import FixedMenu from '../components/fixed-menu.tsui';

const panel = { cards: [{ id: 'a', label: 'A' }, { id: 'b', label: 'B' }] };

export default function Fixed() @{
	<main><FixedMenu panel={panel} /></main>
}
`;

const growingPage = `import { state } from '@markless/core';
import GrowingMenu from '../components/growing-menu.tsui';

export default function Growing() @{
	let panel = state({ cards: [{ id: 'a', label: 'A' }] });
	<main>
		<GrowingMenu panel={panel} />
		<button onClick={() => { panel = { cards: [...panel.cards, { id: 'b', label: 'B' }] }; }}>add</button>
	</main>
}
`;

beforeAll(async () => {
	root = await mkdtemp(join(tmpdir(), 'markless-fixed-prop-list-app-'));
	await cp(resolve(import.meta.dirname, '../fixtures/navigation-stream-app'), root, { recursive: true });
	await mkdir(join(root, 'components'), { recursive: true });
	await writeFile(join(root, 'components/fixed-menu.tsui'), menu('FixedMenu'));
	await writeFile(join(root, 'components/growing-menu.tsui'), menu('GrowingMenu'));
	await writeFile(join(root, 'pages/fixed.tsui'), fixedPage);
	await writeFile(join(root, 'pages/growing.tsui'), growingPage);
	await mkdir(join(root, 'node_modules/@markless'), { recursive: true });
	for (const pkg of ['core', 'router'])
		await symlink(join(packagesRoot, pkg), join(root, 'node_modules/@markless', pkg), 'dir');
	await buildFixture({ root });
}, 240_000);

afterAll(async () => {
	if (root) await rm(root, { recursive: true, force: true });
});

const readBuild = async <T>(name: string) => JSON.parse(await readFile(join(root, '.output/markless/build', name), 'utf8')) as T;

/** The row-building modules the build plans for the first press of a page's controls. */
async function rowBuildersOf(route: string): Promise<string[]> {
	const { modules, closures, routes } = await readBuild<{
		modules: string[];
		closures: number[][];
		routes: { route: string; fallback?: string; consumers: { closure: number; kind: string }[] }[];
	}>('interaction-closures.json');
	const { consumers, fallback } = routes.find((entry) => entry.route === route)!;
	expect(fallback).toBeUndefined();
	const files = consumers
		.filter(({ kind }) => kind === 'boot' || kind === 'action')
		.flatMap(({ closure }) => closures[closure]!.map((index) => modules[index]!));
	return ROW_BUILDERS.filter((id) => files.some((file) => file.endsWith(`${id.replace('web/', 'web/src/')}.ts`) || file.endsWith(`${id}.ts`)));
}

test('a list whose caller passes constants plans no row-building code for its page', async () => {
	expect(await rowBuildersOf('pages/fixed.tsui')).toEqual([]);
});

test('the same list handed state still plans the code that builds its rows', async () => {
	expect(await rowBuildersOf('pages/growing.tsui')).toEqual(ROW_BUILDERS);
});
