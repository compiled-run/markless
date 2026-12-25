import { expect, test } from 'vitest';
import { PropFlowRegistry, throwDevPropFlowRefusals } from '../src/prop-flow.ts';
import { moduleServerReads } from '../src/server-read-branches.ts';
import { transformTsrxModule } from '../src/transform.ts';

const SERVER = '../server/stock.ts';
const READ = 'const stock = computed(async () => countStock());';
const SHOWN = '@try { <p>{stock}</p> } @catch { <p>Unavailable</p> }';

const page = (body: string, markup: string, imports = '', props = '') => `
import { computed, state, storage } from '@markless/core';
import { countStock } from '${SERVER}';
${imports}

export default function Page(${props}) @{
	${body}
	<main>${markup}</main>
}
`;

const shelf = `
import { computed } from '@markless/core';
import { countStock } from '${SERVER}';

export function Shelf() @{
	${READ}
	${SHOWN}
}
`;

const drawer = `
import { state } from '@markless/core';
import { Shelf } from './shelf.tsrx';

export function Drawer({ shown }: { readonly shown?: boolean }) @{
	<section>@if (shown) { <Shelf /> } @else { <p>Closed</p> }</section>
}
`;

const panel = `
import { shared, state } from '@markless/core';

export const panel = shared(() => {
	const view = state({ open: false });
	return { ...view, toggle() { view.open = !view.open; } };
});
`;

// Each file compiled as the client build does, with the interfaces and child files the files before it published.
async function registryOf(files: Readonly<Record<string, string>>, pages = ['page.tsrx'], notYetRecorded?: string): Promise<PropFlowRegistry> {
	const registry = new PropFlowRegistry();
	const interfaces: Record<string, never> = {};
	for (const [name, source] of Object.entries(files)) {
		const transformed = await transformTsrxModule({
			filename: `/app/${name}`,
			moduleId: name,
			source,
			environment: 'client',
			symbols: [],
			routeRoot: pages.includes(name),
			...(pages.includes(name) && { pageAddressProps: [{ exportName: 'default', propName: 'url' }] }),
			serverModuleImports: [SERVER],
			serverReadFacts: moduleServerReads,
			importedModuleInterfaces: interfaces,
		} as never);
		interfaces[`./${name}`] = transformed.moduleGraphInterface as never;
		if (name !== notYetRecorded) registry.record(
			`/app/${name}`,
			transformed.propFlow!,
			new Map(
				transformed.propFlow!.edges.flatMap((edge) =>
					edge.importSource ? [[edge.id, `/app/${edge.importSource.slice(2)}`] as const] : [],
				),
			),
		);
	}
	return registry;
}

const messages = async (files: Readonly<Record<string, string>>, pages?: string[], notYetRecorded?: string) =>
	(await registryOf(files, pages, notYetRecorded)).serverReadRefusals().map((refusal) => refusal.message);

const toggle = '<button onClick={() => (open = !open)}>Toggle</button>';
const OPEN = `${READ}\n\tlet open = state(false);`;

test('a server read whose @try is only inside an @if the browser opens is refused, naming the read, the branch and the state', async () => {
	const found = await messages({ 'page.tsrx': page(OPEN, `${toggle} @if (open) { ${SHOWN} }`) });
	expect(found).toHaveLength(1);
	expect(found[0]).toMatch(/^MARKLESS_SERVER_READ_IN_BROWSER_BRANCH: \/app\/page\.tsrx:9:\d+: /);
	expect(found[0]).toContain('the async computed "stock" of <Page>');
	expect(found[0]).toContain('its @try is only inside @if (open)');
	expect(found[0]).toContain('only after the browser changes `open`');
	expect(found[0]).toContain('Put the @try around the @if');
});

test.each([
	['a @switch arm', `${READ}\n\tlet tab = state('a');`, `<button onClick={() => (tab = 'b')}>B</button> @switch (tab) { @case 'a': { <i>a</i> } @case 'b': { ${SHOWN} } }`],
	['a computed over the state', `${OPEN}\n\tconst shown = computed(() => open && true);`, `${toggle} @if (shown) { ${SHOWN} }`],
	['the state beside a loaded value', `${OPEN}\n\tconst user = computed(async () => ({ admin: true }));`, `${toggle} @try { @if (open && user.admin) { ${SHOWN} } } @catch { <i>No</i> }`],
	['the state inside a branch the server decides', `${OPEN}\n\tconst admin = http.locals.admin;`, `${toggle} @if (admin) { @if (open) { ${SHOWN} } }`],
	['a state that starts from the request', `${READ}\n\tlet open = state(http.locals.open);`, `${toggle} @if (open) { ${SHOWN} }`],
	['a state the page body writes before it is shown', `${READ}\n\tlet open = state(true);\n\topen = http.locals.open;`, `${toggle} @if (open) { ${SHOWN} }`],
	['one branch the browser opens and one the server decides', `${OPEN}\n\tconst admin = http.locals.admin;`, `${toggle} @if (admin) { ${SHOWN} } @if (open) { ${SHOWN} }`],
])('a server read shown only through %s is refused', async (_, body, markup) => {
	expect(await messages({ 'page.tsrx': page(body, markup, '', '{ http }') })).toHaveLength(1);
});

test.each([
	['a branch decided by the request', `${READ}\n\tconst admin = http.locals.admin;\n\tlet open = state(false);`, `${toggle} @if (admin) { ${SHOWN} }`],
	['a state copied from the request that nothing writes', `${READ}\n\tlet admin = state(http.locals.admin);`, `@if (admin) { ${SHOWN} }`],
	['a branch decided by the page address', `${READ}\n\tconst open = computed(() => url.searchParams.has('open'));`, `@if (open) { ${SHOWN} }`],
	['a branch every load starts with', OPEN, `${toggle} @if (!open) { ${SHOWN} } @else { <p>Editing</p> }`],
	['the @case every load starts with', `${READ}\n\tlet tab = state('a');`, `<button onClick={() => (tab = 'b')}>B</button> @switch (tab) { @case 'a': { ${SHOWN} } @case 'b': { <i>b</i> } }`],
	['a comparison every load starts with', `${READ}\n\tlet tab = state('a');`, `<button onClick={() => (tab = 'b')}>B</button> @if (tab === 'a') { ${SHOWN} }`],
	['a @try around the branch', OPEN, `${toggle} @try { @if (open) { <p>{stock}</p> } } @catch { <p>Unavailable</p> }`],
	['a second @try outside the branch', OPEN, `${toggle} ${SHOWN} @if (open) { ${SHOWN} }`],
])('a server read shown through %s builds', async (_, body, markup) => {
	expect(await messages({ 'page.tsrx': page(body, markup, '', '{ http, url }') })).toEqual([]);
});

test('a storage() branch builds: its cookie travels with the request, so the server shows what the browser does', async () => {
	const source = page(READ, `<button onClick={() => (view = 'open')}>Open</button> @if (view === 'open') { ${SHOWN} }`, `let view = storage('view', 'shut');`);
	expect(await messages({ 'page.tsrx': source })).toEqual([]);
});

const placed = (markup: string, body = 'let open = state(false);', imports = `import { Shelf } from './shelf.tsrx';`) => page(body, markup, imports);

test('a component that reads server code, rendered only inside a branch the browser opens, is refused and named', async () => {
	const [message] = await messages({ 'shelf.tsrx': shelf, 'page.tsrx': placed(`${toggle} @if (open) { <Shelf /> }`) });
	expect(message).toContain('of <Shelf> in /app/shelf.tsrx');
	expect(message).toContain('<Page> renders <Shelf> only inside @if (open)');
	expect(message).toContain('Render <Shelf> outside the @if');
});

test('a component that reads server code in rows the browser adds is refused', async () => {
	const source = placed(`<button onClick={() => (rows = [...rows, rows.length])}>Add</button><ul>@for (const row of rows; key row) { <li><Shelf /></li> }</ul>`, 'let rows = state([]);');
	expect(await messages({ 'shelf.tsrx': shelf, 'page.tsrx': source })).toEqual([expect.stringContaining('@for (row of rows)')]);
});

test.each([
	['always', `${toggle} <Shelf />`, 0],
	['in a branch every load starts with', `${toggle} @if (!open) { <Shelf /> }`, 0],
])('a component that reads server code, rendered %s, builds', async (_, markup, count) => {
	expect(await messages({ 'shelf.tsrx': shelf, 'page.tsrx': placed(markup) })).toHaveLength(count);
});

test.each([
	['a state that starts closed', '<Drawer shown={open} />', 1],
	['an expression over a state that starts closed', '<Drawer shown={open || false} />', 1],
	['a constant', '<Drawer shown={true} />', 0],
	['nothing', '<Drawer />', 0],
])('a component whose branch reads a prop, handed %s', async (_, markup, count) => {
	const files = { 'shelf.tsrx': shelf, 'drawer.tsrx': drawer, 'page.tsrx': placed(`${toggle} ${markup}`, undefined, `import { Drawer } from './drawer.tsrx';`) };
	expect(await messages(files)).toHaveLength(count);
});

test('a prop that carries a state that starts open builds', async () => {
	const files = { 'shelf.tsrx': shelf, 'drawer.tsrx': drawer, 'page.tsrx': placed(`${toggle} <Drawer shown={open} />`, 'let open = state(true);', `import { Drawer } from './drawer.tsrx';`) };
	expect(await messages(files)).toEqual([]);
});

test('a branch on shared() state is refused when any file writes it, and named as the author reads it', async () => {
	const files = { 'panel.tsrx': panel, 'page.tsrx': page(`const side = panel();\n\t${READ}`, `<button onClick={() => side.toggle()}>Toggle</button> @if (side.open) { ${SHOWN} }`, `import { panel } from './panel.tsrx';`) };
	expect(await messages(files)).toEqual([expect.stringContaining('the browser changes `panel.open`')]);
});

test('the dev server refuses it as the build does, for the file being compiled', async () => {
	const registry = await registryOf({ 'shelf.tsrx': shelf, 'page.tsrx': placed(`${toggle} @if (open) { <Shelf /> }`) });
	expect(() => throwDevPropFlowRefusals(registry, '/app/page.tsrx')).toThrow('MARKLESS_SERVER_READ_IN_BROWSER_BRANCH');
	expect(() => throwDevPropFlowRefusals(registry, '/app/other.tsrx')).not.toThrow();
});

test('a read shown in two closed branches is refused once, naming both', async () => {
	const source = page(`${OPEN}\n\tlet wide = state(false);`, `${toggle} <button onClick={() => (wide = !wide)}>Wide</button> @if (open) { ${SHOWN} } @if (wide) { ${SHOWN} }`);
	const found = await messages({ 'page.tsrx': source });
	expect(found).toHaveLength(1);
	expect(found[0]).toContain('behind 2 branches that only the browser opens');
	expect(found[0]).toContain('@if (open)');
	expect(found[0]).toContain('@if (wide)');
});

test('a read inside a closed branch of a closed branch is refused naming both', async () => {
	const source = page(`${OPEN}\n\tlet wide = state(false);`, `${toggle} <button onClick={() => (wide = !wide)}>Wide</button> @if (open) { @if (wide) { ${SHOWN} } }`);
	const found = await messages({ 'page.tsrx': source });
	expect(found).toHaveLength(1);
	expect(found[0]).toContain('@if (open)');
	expect(found[0]).toContain('@if (wide)');
});

test('a component that reads server code, rendered in two closed branches, is refused naming both', async () => {
	const source = placed(`${toggle} <button onClick={() => (wide = !wide)}>Wide</button> @if (open) { <Shelf /> } @if (wide) { <Shelf /> }`, 'let open = state(false);\n\tlet wide = state(false);');
	const found = await messages({ 'shelf.tsrx': shelf, 'page.tsrx': source });
	expect(found).toHaveLength(1);
	expect(found[0]).toContain('@if (open)');
	expect(found[0]).toContain('@if (wide)');
});

const STORE = `const store = shared(() => { ${READ} return { stock }; });`;
const OUTER = 'const outer = shared(() => { const inner = store(); return { stock: computed(() => inner.stock) }; });';
const HELD = '@try { <p>{held.stock}</p> } @catch { <p>Unavailable</p> }';
const HOLDS = 'const held = store();';
const sharedPage = (markup: string, body = HOLDS, more = '') => `
import { computed, shared, state } from '@markless/core';
import { countStock } from '${SERVER}';
${STORE}
${OUTER}
function Shows() @{
	${HOLDS}
	${HELD}
}
${more}
export default function Page() @{
	${body}
	let open = state(false);
	<main>${toggle} ${markup}</main>
}
`;
const wrapper = 'function Wrapper() @{ <section><Shows /></section> }';

test.each([
	['its own page only in a branch the browser opens', sharedPage(`@if (open) { ${HELD} }`), ['its @try is only inside @if (open)']],
	['a component only a closed branch renders', sharedPage('@if (open) { <Shows /> }', ''), ['<Page> renders <Shows> only inside @if (open)']],
	['a component two levels below that branch', sharedPage('@if (open) { <Wrapper /> }', '', wrapper), ['<Page> renders <Wrapper> only inside @if (open)']],
	['two closed places', sharedPage(`@if (open) { ${HELD} } @if (open) { <Shows /> }`), ['its @try is only inside', '<Page> renders <Shows> only inside', 'Fix one of them']],
])('a shared() server read shown by %s is refused once, naming the definition', async (_, source, told) => {
	const found = await messages({ 'page.tsrx': source });
	expect(found).toHaveLength(1);
	expect(found[0]).toContain('the async computed "stock" of shared() `store`, used in /app/page.tsrx, reads server code');
	for (const text of told) expect(found[0]).toContain(text);
});

test('a shared() server read reached through another definition is refused too', async () => {
	expect(await messages({ 'page.tsrx': sharedPage(`@if (open) { ${HELD} }`, 'const held = outer();') })).toHaveLength(1);
});

test.each([
	['the page shows it outside the branch', sharedPage(`${HELD} @if (open) { ${HELD} }`)],
	['the page shows it and a closed branch renders a component that does', sharedPage(`${HELD} @if (open) { <Shows /> }`)],
	['another component shows it', sharedPage(`<Shows /> @if (open) { ${HELD} }`)],
	['a component further down shows it', sharedPage(`<Wrapper /> @if (open) { ${HELD} }`, HOLDS, wrapper)],
	['nothing shows it', sharedPage('<p>Quiet</p>')],
])('a shared() server read behind a closed branch builds when %s', async (_, source) => {
	expect(await messages({ 'page.tsrx': source })).toEqual([]);
});

const TAKEN = '@try { <p>{stock}</p> } @catch { <p>Unavailable</p> }';

test.each([
	['out of the call', 'const { stock } = store();', TAKEN],
	['out of the held value', `${HOLDS} const { stock } = held;`, TAKEN],
	['by a member', `${HOLDS} const stock = held.stock;`, TAKEN],
	['out of the call, under another name', 'const { stock: left } = store();', TAKEN.replace('{stock}', '{left}')],
])('a shared() server read taken %s is judged as the value itself, in one file and across two', async (_, taken, markup) => {
	const closed = sharedPage(`@if (open) { ${markup} }`, taken);
	const shown = sharedPage(`<Shows /> @if (open) { ${HELD} }`).replace(`${HOLDS}\n\t${HELD}`, `${taken}\n\t${markup}`);
	expect(shown).toContain(`${taken}\n\t${markup}`);
	for (const split of [false, true]) {
		const files = (page: string): Record<string, string> =>
			split
				? {
						'stores.tsrx': `import { computed, shared } from '@markless/core';\nimport { countStock } from '${SERVER}';\nexport ${STORE}\n`,
						'page.tsrx': page.replace(STORE, "import { store as shop } from './stores.tsrx';").replaceAll('store()', 'shop()'),
					}
				: { 'page.tsrx': page };
		expect(await messages(files(closed))).toEqual([expect.stringContaining('the async computed "stock" of shared() `store`')]);
		expect(await messages(files(shown))).toEqual([]);
	}
});

test('one page showing a shared() server read does not load it for another page', async () => {
	const stores = `import { computed, shared } from '@markless/core';\nimport { countStock } from '${SERVER}';\nexport ${STORE}\n`;
	const using = (markup: string) => `
import { state } from '@markless/core';
import { store } from './stores.tsrx';
export default function Page() @{
	${HOLDS}
	let open = state(false);
	<main>${toggle} ${markup}</main>
}
`;
	const pages = ['page.tsrx', 'other.page.tsrx'];
	const closed = using(`@if (open) { ${HELD} }`);
	const found = await messages({ 'stores.tsrx': stores, 'page.tsrx': closed, 'other.page.tsrx': using(HELD) }, pages);
	expect(found).toEqual([expect.stringContaining('/app/page.tsrx:')]);
	// A top component that is no page, as a layout, may be on screen with the page.
	expect(await messages({ 'stores.tsrx': stores, 'page.tsrx': closed, 'layout.tsrx': using(HELD) }, pages)).toEqual([]);
});

test('in dev, a shared() server read is not refused while a component of the page is not compiled yet', async () => {
	const source = sharedPage(`<Later /> @if (open) { ${HELD} }`).replace(STORE, `import { Later } from './later.tsrx';\n${STORE}`);
	const files = { 'later.tsrx': 'export function Later() @{ <p>Later</p> }\n', 'page.tsrx': source };
	expect(await messages(files, undefined, 'later.tsrx')).toEqual([]);
	expect(await messages(files)).toHaveLength(1);
});
