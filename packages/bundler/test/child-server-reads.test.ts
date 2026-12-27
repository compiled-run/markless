import { mkdirSync, mkdtempSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'pathe';
import { afterAll, expect, test } from 'vitest';
import { moduleNameUses } from '@markless/compiler';
import { bundledFile } from '../src/bundled-file.ts';
import { refusedChildReads, type ChildReadGraph } from '../src/child-server-reads.ts';
import { PropFlowRegistry } from '../src/prop-flow.ts';
import { moduleServerReads } from '../src/server-read-branches.ts';
import { symbolVirtualModuleId } from '../src/source-module.ts';
import { transformTsrxModule } from '../src/transform.ts';

const SERVER = './stock.ts';
const roots: string[] = [];
afterAll(() => roots.forEach((root) => rmSync(root, { recursive: true, force: true })));

const reader = `
import { computed } from '@markless/core';
import { stockOf } from '${SERVER}';

export function Reader({ item, note }: { item?: unknown; note?: unknown }) @{
	const stock = computed(async () => stockOf(item));
	@try { <p>{stock}</p> } @catch { <p>{note}</p> }
}
`;

const page = (markup: string, body = '', imports = `import { Reader } from './reader.tsui';`) => `
import { computed, shared, state, storage } from '@markless/core';
import { stockOf } from '${SERVER}';
${imports}

export default function Page({ url, params, other }) @{
	${body}
	<main>${markup}</main>
}
`;

// The reason the build gives for refusing the read in reader.tsui, or 'asks the page'. Files compile in the order given.
async function verdict(
	files: Readonly<Record<string, string>>,
	/** Per file, the ids of modules Markless generated that import it, given the app's root. */
	generated: (root: string) => Readonly<Record<string, string[]>> = () => ({}),
): Promise<string> {
	const root = realpathSync(mkdtempSync(join(tmpdir(), 'markless-child-reads-')));
	roots.push(root);
	const all: Record<string, string> = { 'reader.tsui': reader, 'stock.ts': 'export {}', ...files };
	const registry = new PropFlowRegistry();
	const interfaces: Record<string, never> = {};
	const importers = new Map<string, string[]>();
	for (const [name, source] of Object.entries(all)) {
		const file = join(root, name);
		mkdirSync(dirname(file), { recursive: true });
		writeFileSync(file, source);
		const uses = moduleNameUses(source, file);
		for (const specifier of [...uses.imports.map((entry) => entry.specifier), ...uses.exports.flatMap((entry) => entry.from?.specifier ?? [])]) {
			const target = resolve(root, specifier);
			importers.set(target, [...(importers.get(target) ?? []), file]);
		}
		if (!name.endsWith('.tsui')) continue;
		const isPage = name.startsWith('page');
		const transformed = await transformTsrxModule({
			filename: file,
			moduleId: name,
			source,
			environment: 'client',
			symbols: [],
			routeRoot: isPage,
			...(isPage && {
				pageAddressProps: [
					{ exportName: 'default', propName: 'url' },
					{ exportName: 'default', propName: 'params' },
				],
			}),
			serverModuleImports: [SERVER],
			serverReadFacts: moduleServerReads,
			childServerReads: { refused: [] },
			importedModuleInterfaces: interfaces,
		} as never);
		interfaces[`./${name}`] = transformed.moduleGraphInterface as never;
		registry.record(
			file,
			transformed.propFlow!,
			new Map(
				transformed.propFlow!.edges.flatMap((edge) =>
					edge.importSource ? [[edge.id, resolve(root, edge.importSource.replace('barrel.ts', 'reader.tsui'))] as const] : [],
				),
			),
		);
	}
	for (const [name, ids] of Object.entries(generated(root)))
		importers.set(join(root, name), [...(importers.get(join(root, name)) ?? []), ...ids]);
	const graph: ChildReadGraph = {
		getModuleIds: () => [...importers.keys(), ...Object.keys(all).map((name) => join(root, name))].values(),
		getModuleInfo: (id) => ({ importers: importers.get(id) ?? [], dynamicImporters: [] }),
		resolve: async (specifier, importer) => ({ id: resolve(dirname(importer!), specifier) }) as never,
	};
	const refused = await refusedChildReads(graph, registry, root, true, (file) =>
		bundledFile(file, 'text'),
	);
	return refused.length === 0 ? 'asks the page' : refused[0]!.reason.replaceAll(`${root}/`, '');
}

const LOADED = `const row = computed(async () => stockOf(1)); const rows = computed(async () => stockOf(2));`;
const inTry = (markup: string) => `@try { <div>${markup}</div> } @pending { <p>Loading</p> }`;

test.each([
	['a literal', page('<Reader item="a" />')],
	['a constant object', page('<Reader item={{ id: 1 }} />')],
	['a literal here and another there', page('<><Reader item="a" /><Reader item={2} /></>')],
	['no value at all', page('<Reader />')],
	['a path param', page('<Reader item={params.id} />')],
	['the whole address', page('<Reader item={url} />')],
	['a computed over the address', page('<Reader item={tab} />', `const tab = computed(() => Number(url.searchParams.get('tab') ?? '1'));`)],
	['the address through functions of the file', page('<Reader item={tab} />', `const tab = computed(() => tabOf(url));`, `import { Reader } from './reader.tsui';\nconst FIRST = Math.max(1, 0);\nconst tabOf = (from) => Number(read(from) ?? FIRST);\nfunction read(from) { return from ? from.searchParams.get('tab') : read(null); }`)],
	['text built from the address', page('<Reader item={`item-${params.id}`} />')],
	['a number read from the address in the component body', page('<Reader item={id} />', 'const id = Number(params.id);')],
	['every path param, spread', page('<Reader {...params} />')],
	['a field of a loaded value', page(inTry('<Reader item={row.id} />'), LOADED)],
	['the address and a loaded value together', page(inTry('<Reader item={row.id + params.id} />'), LOADED)],
	['a field of each row of a loaded list', page(inTry('@for (const entry of rows; key entry.id) { <Reader item={entry.name} /> }'), LOADED)],
	['browser state in a prop the read does not use', page('<><Reader item="a" note={open} /><button onClick={() => open++}>x</button></>', 'let open = state(0);')],
])('a caller that passes %s: the read asks the page', async (_, source) => {
	expect(await verdict({ 'page.tsui': source })).toBe('asks the page');
});

const CHANGES = 'which the browser can change';
const UNTRACED = 'which the build cannot trace to a constant, the page address or loaded data';

test.each([
	['state()', page('<><Reader item={open} /><button onClick={() => open++}>x</button></>', 'let open = state(0);'), '`open`', CHANGES],
	['a value an event gave it', page('<><Reader item={typed} /><input onInput={(event) => (typed = event.currentTarget.value)} /></>', `let typed = state('');`), '`typed`', CHANGES],
	['a computed over state()', page('<><Reader item={next} /><button onClick={() => open++}>x</button></>', 'let open = state(0); const next = computed(() => open + 1);'), '`next`', CHANGES],
	['the address next to state()', page('<><Reader item={params.id + open} /><button onClick={() => open++}>x</button></>', 'let open = state(0);'), '`params.id + open`', CHANGES],
	['a loaded value that depends on state()', page(`<>${inTry('<Reader item={row.id} />')}<button onClick={() => open++}>x</button></>`, 'let open = state(0); const row = computed(async () => (await fetch(`/api/${open}`)).json());'), '`row.id`', CHANGES],
	['rows of a list that depends on state()', page(`<>${inTry('@for (const entry of rows; key entry.id) { <Reader item={entry.id} /> }')}<button onClick={() => open++}>x</button></>`, 'let open = state(0); const rows = computed(async () => (await fetch(`/api/${open}`)).json());'), '`entry.id`', CHANGES],
	['shared() state', page('<Reader item={picked.id} />', 'const picked = usePicked();', `import { Reader } from './reader.tsui';\nconst usePicked = shared(() => { const view = state({ id: 1 }); return { ...view, pick() { view.id++; } }; });`), '`picked.id`', CHANGES],
	['storage()', page('<Reader item={theme} />', `let theme = storage('theme', 'light');`), '`theme`', CHANGES],
	['the result of a call', page('<Reader item={stockOf()} />'), '`stockOf()`', UNTRACED],
	['a value read from the browser', page('<Reader item={width} />', 'const width = computed(() => (typeof window === "undefined" ? 0 : window.innerWidth));'), '`window`', UNTRACED],
	['a random value from a function of the file', page('<Reader item={drawn} />', 'const drawn = computed(() => pick());', `import { Reader } from './reader.tsui';\nfunction pick() { return roll() + 1; }\nfunction roll() { return Math.random(); }`), '`Math`', UNTRACED],
	['a value a function of the file changes', page('<Reader item={next} />', 'const next = computed(() => count());', `import { Reader } from './reader.tsui';\nlet calls = 0;\nfunction count() { calls += 1; return calls; }`), '`calls`', UNTRACED],
	['another prop of the page', page('<Reader item={other} />'), '`other`', 'which is not the page address'],
])('a caller that passes %s: refused, naming the caller and what it passes', async (_, source, passed, why) => {
	const reason = await verdict({ 'page.tsui': source });
	expect(reason).toContain('<Page> in page.tsui');
	expect(reason).toContain(passed);
	expect(reason).toContain(why);
});

const section = (pass: string) => `
import { Reader } from './reader.tsui';

export function Section(props: { item?: unknown; id?: unknown }) @{
	<section><Reader ${pass} /></section>
}
`;
const SECTION = `import { Section } from './section.tsui';`;

test('a prop handed on through a component between: its own callers decide', async () => {
	for (const pass of ['item={props.id}', '{...props}']) {
		const known = page('<Section id={params.id} item="a" />', '', SECTION);
		expect(await verdict({ 'section.tsui': section(pass), 'page.tsui': known }), pass).toBe('asks the page');
		const reason = await verdict({
			'section.tsui': section(pass),
			'page.tsui': known,
			'page-b.tsui': page('<><Section id={open} item={open} /><button onClick={() => open++}>x</button></>', 'let open = state(0);', SECTION),
		});
		expect(reason, pass).toContain('<Section> in section.tsui hands it its own prop');
		expect(reason, pass).toContain('<Page> in page-b.tsui passes it `open`');
	}
});

test.each([
	['uses it as a value in markup code', { 'page.tsui': page('<Reader item="a" />', '', `import { Reader } from './reader.tsui';\nexport const views = { stock: Reader };`) }, 'page.tsui uses it outside markup'],
	['imports the whole module', { 'page.tsui': page('<Reader item="a" />', '', `import { Reader } from './reader.tsui';\nimport * as parts from './reader.tsui';\nexport const all = parts;`) }, 'page.tsui uses it outside markup'],
	['uses it in a plain module', { 'page.tsui': page('<Reader item="a" />'), 'mount.ts': `import { Reader } from './reader.tsui';\nexport const mount = [Reader];` }, 'mount.ts uses it outside markup'],
	['uses it in a plain module, through a file that re-exports it', { 'barrel.ts': `export { Reader as Stock } from './reader.tsui';`, 'page.tsui': page('<Reader item="a" />'), 'mount.ts': `import { Stock } from './barrel.ts';\nexport const mount = [Stock];` }, 'mount.ts uses it outside markup'],
	['loads it on demand', { 'page.tsui': page('<Reader item="a" />'), 'later.ts': `export const later = () => import('./reader.tsui');` }, 'later.ts uses it outside markup'],
	['never renders it', {}, 'the build sees no component that renders <Reader>'],
] as const)('a build where a file %s: refused, because a caller may be unseen', async (_, files, why) => {
	expect(await verdict(files)).toContain(why);
});

test('a module Markless generated for the page imports the component a block of the page renders deeper: it hides no caller', async () => {
	const files = {
		'section.tsui': section('item={props.id}'),
		'page.tsui': page('@if (open) { <Section id="a" /> } @else { <button onClick={() => (open = true)}>x</button> }', 'let open = state(false);', `import { Section } from './section.tsui';`),
	};
	const drawsBlock = (root: string) => ({ 'reader.tsui': [`\0${symbolVirtualModuleId(join(root, 'page.tsui'), 'symbol:1')}`] });
	expect(await verdict(files, drawsBlock)).toBe('asks the page');
});

test('a file that only re-exports the component, and one that uses its neighbours, hide no caller', async () => {
	expect(
		await verdict({
			'reader.tsui': `${reader}\nexport const unit = 'pcs';`,
			'barrel.ts': `export * from './reader.tsui';`,
			'units.ts': `import { unit } from './reader.tsui';\nexport const units = [unit];`,
			'page.tsui': page('<Reader item="a" />', '', `import { Reader } from './barrel.ts';`),
		}),
	).toBe('asks the page');
});
