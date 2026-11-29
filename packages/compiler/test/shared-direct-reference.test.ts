import { describe, expect, test } from 'vitest';
import {
	collectTsrxModuleDiagnostics,
	compileTsrxModule,
	type CompileTsrxModuleResult,
} from '../src/index.ts';
import { widgetRootComponents } from '../src/passes/public-render/shared-seed-pass.ts';
import { compileTsrxModulesWithInterfaces } from './multi-module-compile-support.ts';

// `trophies.won` read directly compiles to exactly what `const trophies = trophiesState()`
// compiled to. Each pair below is written so both spellings sit at the same source
// offsets (the direct one is padded with spaces), so the emitted modules, render data
// and state payload can be compared whole once the definition's name is aligned.

const CALL_LINE = 'const trophies = trophiesState();';
const BLANK_LINE = ' '.repeat(CALL_LINE.length);

function definitionModule(name: 'trophies' | 'trophiesState', options = '') {
	const declared = name === 'trophies' ? 'trophies     ' : 'trophiesState';
	return `import { shared, state, computed } from '@markless/core';
import { fill } from './fill.ts';

export const ${declared} = shared(() => {
	const box = state({ won: [] as string[], title: 'Cabinet', open: false });
	const count = computed(() => box.won.length);
	return {
		...box,
		count,
		award(name: string) {
			box.won.push(name);
		},
	};
}${options});

function Plaque({ cabinet }: { cabinet: { title: string } }) @{
	<em data-plaque>{cabinet.title}</em>
}
`;
}

const uses: Record<string, string> = {
	'a field read in markup': `<b>{trophies.title}</b>`,
	'a write in a handler': `<button onClick={() => { trophies.title = 'Shelf'; }}>Rename</button>`,
	'a returned method called from a handler': `<button onClick={() => trophies.award('gold')}>Award</button>`,
	'a returned computed': `<i>{trophies.count}</i>`,
	'a computed in the component': `const doubled = computed(() => trophies.count * 2);\n\t<i>{doubled}</i>`,
	'an @if and a @for': `<div>@if (trophies.open) { <b>open</b> } @for (const name of trophies.won; key name) { <span>{name}</span> }</div>`,
	'the whole value as a prop': `<Plaque cabinet={trophies} />`,
	'a seed from props': `trophies.title = title;\n\t<b>{trophies.title}</b>`,
};

function consumer(callLine: string, use: string) {
	return `
export function Shelf({ title }: { title: string }) @{
	${callLine}
	${use}
}
`;
}

async function compileOne(source: string): Promise<CompileTsrxModuleResult> {
	return compileTsrxModule({
		filename: 'src/trophies.tsrx',
		source,
		buildId: 'build',
		resolverId: 'resolver',
		symbols: [],
	});
}

function emitted(result: CompileTsrxModuleResult): string {
	return [
		result.publicRenderModule.moduleSource,
		result.publicRenderModule.ssrModuleSource,
		...result.symbolModules.modules.map((module) => module.source),
		JSON.stringify(result.renderData),
		JSON.stringify(result.protocolState),
	].join('\n');
}

function errors(result: CompileTsrxModuleResult) {
	return collectTsrxModuleDiagnostics(result).filter((item) => item.severity === 'error');
}

describe('a shared() value read directly in the module that defines it', () => {
	for (const [name, use] of Object.entries(uses)) {
		test(`${name} compiles to what the call form compiles to`, async () => {
			const direct = await compileOne(definitionModule('trophies') + consumer(BLANK_LINE, use));
			const call = await compileOne(definitionModule('trophiesState') + consumer(CALL_LINE, use));

			expect(errors(direct)).toEqual([]);
			expect(errors(call)).toEqual([]);
			expect(emitted(direct)).toBe(emitted(call).replaceAll('trophiesState', 'trophies'));
			expect(direct.semanticGraph.sharedInstances).toEqual([
				expect.objectContaining({
					definitionId: 'shared:src/trophies.tsrx#trophies',
					localName: 'trophies',
					componentName: 'Shelf',
				}),
			]);
		});
	}
});

test('a shared() value that is one state object, passed whole to a function from a handler, compiles to what the call form compiles to', async () => {
	const basket = (name: 'basket' | 'basketState', line: string) => `import { shared, state } from '@markless/core';
import { fill } from './fill.ts';

export const ${name === 'basket' ? 'basket     ' : 'basketState'} = shared(() => {
	const contents = state({ count: 0, note: 'empty' });
	return { ...contents };
});

export function Basket() @{
	${line}
	<button onClick={() => fill(basket)}>Fill {basket.count}</button>
}
`;
	const callLine = 'const basket = basketState();';
	const direct = await compileOne(basket('basket', ' '.repeat(callLine.length)));
	const call = await compileOne(basket('basketState', callLine));

	expect(errors(direct)).toEqual([]);
	expect(emitted(direct)).toBe(emitted(call).replaceAll('basketState', 'basket'));
});

describe('a shared() value read directly from another file', () => {
	const shelf = (importLine: string, local: string, callLine: string) => `${importLine}
export function Shelf() @{
	${callLine}
	<section>
		<b>{${local}.title}</b>
		<i>{${local}.count}</i>
		<button onClick={() => ${local}.award('gold')}>Award</button>
		<button onClick={() => { ${local}.open = !${local}.open; }}>Open</button>
	</section>
}
`;

	async function compileShelf(definitionName: 'trophies' | 'trophiesState', shelfSource: string) {
		const results = await compileTsrxModulesWithInterfaces([
			{ filename: 'src/fill.ts', source: 'export function fill() {}\n', importSource: './fill.ts' },
			{
				filename: 'src/trophies.tsrx',
				source: definitionModule(definitionName),
				importSource: './trophies.tsrx',
			},
			{
				filename: 'src/index.ts',
				source: `export { ${definitionName} as cabinet } from './trophies.tsrx';\n`,
				importSource: './index.ts',
			},
			{
				filename: 'src/outer.ts',
				source: `export { cabinet as shelfPrize } from './index.ts';\n`,
				importSource: './outer.ts',
			},
			{ filename: 'src/shelf.tsrx', source: shelfSource },
		]);
		return results.at(-1)!;
	}

	const callForm = (importLine: string) =>
		compileShelf('trophiesState', shelf(importLine, 'prize', 'const prize = trophiesState();'));

	for (const [name, importLine] of Object.entries({
		'imported under a new name': `import { trophies as prize } from './trophies.tsrx';`,
		'through a re-export under a new name': `import { cabinet as prize } from './index.ts';`,
		'through two re-exports': `import { shelfPrize as prize } from './outer.ts';`,
	})) {
		test(`${name} reads and writes the defining file's nodes, as the call form does`, async () => {
			const direct = await compileShelf('trophies', shelf(importLine, 'prize', BLANK_LINE.slice(0, 30)));
			const call = await callForm(`import { trophiesState } from './trophies.tsrx';`);

			expect(errors(direct)).toEqual([]);
			expect(direct.semanticGraph.sharedInstances).toEqual([
				expect.objectContaining({
					definitionId: 'shared:src/trophies.tsrx#trophies',
					localName: 'prize',
					componentName: 'Shelf',
				}),
			]);
			const symbols = (result: CompileTsrxModuleResult) =>
				result.symbolModules.modules.map((module) => module.source.replace(/^import .*\n/gm, ''));
			expect(symbols(direct)).toEqual(
				symbols(call).map((source) => source.replaceAll('trophiesState', 'trophies')),
			);
			expect(JSON.stringify(direct.protocolState)).toBe(
				JSON.stringify(call.protocolState).replaceAll('trophiesState', 'trophies'),
			);
		});
	}

	test('through a namespace import is refused with advice to import it by name', async () => {
		const result = await compileShelf(
			'trophies',
			`import * as lib from './trophies.tsrx';
export function Shelf() @{
	<b>{lib.trophies.title}</b>
}
`,
		);

		expect(errors(result)).toEqual([
			expect.objectContaining({
				code: 'MARKLESS_SHARED_NAMESPACE_REFERENCE',
				message: expect.stringContaining('`lib.trophies`'),
			}),
		]);
	});

	test('a namespace call keeps compiling', async () => {
		const result = await compileShelf(
			'trophies',
			`import * as lib from './trophies.tsrx';
export function Shelf() @{
	const prize = lib.trophies();
	<b>{prize.title}</b>
}
`,
		);
		expect(errors(result)).toEqual([]);
		expect(result.semanticGraph.sharedInstances).toEqual([
			expect.objectContaining({ definitionId: 'shared:src/trophies.tsrx#trophies', localName: 'prize' }),
		]);
	});
});

describe('a subtree-scoped shared() value read directly', () => {
	const family = (name: 'tabs' | 'tabsState', line: (local: string) => string) => `
import { shared, state } from '@markless/core';

export const ${name === 'tabs' ? 'tabs     ' : 'tabsState'} = shared(() => {
	const s = state({ open: '' });
	return { ...s, show(next: string) { s.open = next; } };
}, { scope: 'subtree' });

export function Tabs({ open, children }: { open: string; children?: unknown }) @{
	${line('Tabs')}
	tabs.open = open;
	<div data-tabs>{children}</div>
}

export function Tab({ name }: { name: string }) @{
	${line('Tab')}
	<button ui-selected={tabs.open === name} onClick={() => tabs.show(name)}>{name}</button>
}

export function Panel({ name }: { name: string }) @{
	${line('Panel')}
	@if (tabs.open === name) {
		<section>{name}</section>
	}
}

export function Page() @{
	<main>
		<Tabs open="a"><Tab name="a" /><Tab name="b" /><Panel name="a" /></Tabs>
		<Tabs open="b"><Tab name="a" /><Tab name="b" /><Panel name="b" /></Tabs>
	</main>
}
`;
	const callLine = 'const tabs = tabsState();';
	const blank = ' '.repeat(callLine.length);

	test('belongs to the same root and compiles to what the call form compiles to', async () => {
		const direct = await compileOne(family('tabs', () => blank));
		const call = await compileOne(family('tabsState', () => callLine));

		expect(errors(direct)).toEqual([]);
		expect([...widgetRootComponents(direct as never)]).toEqual([
			['shared:src/trophies.tsrx#tabs', 'Tabs'],
		]);
		expect([...widgetRootComponents(call as never)]).toEqual([
			['shared:src/trophies.tsrx#tabsState', 'Tabs'],
		]);
		expect(emitted(direct)).toBe(emitted(call).replaceAll('tabsState', 'tabs'));
	});

	test('without a scope warns about the family shape, naming every component that reads it', async () => {
		const direct = await compileOne(
			family('tabs', () => blank).replace(", { scope: 'subtree' })", ')'),
		);
		expect(
			collectTsrxModuleDiagnostics(direct).find(
				(item) => item.code === 'MARKLESS_SHARED_FAMILY_SCOPE_IMPLICIT',
			)?.message,
		).toMatch(/Tabs.*Tab.*Panel/);
	});
});

describe('a direct read that cannot resolve is a build error', () => {
	const definition = `import { shared, state } from '@markless/core';
export const trophies = shared(() => {
	const box = state({ title: 'Cabinet', won: [] as string[] });
	return box;
});
`;

	test('a component that also declares its own binding of the same name', async () => {
		const result = await compileOne(`${definition}
export function Shelf() @{
	<p>{trophies.title}{['a'].map((trophies) => trophies)}</p>
}
`);
		expect(errors(result)).toEqual([
			expect.objectContaining({
				code: 'MARKLESS_SHARED_REFERENCE_SHADOWED',
				message: '"Shelf" reads the shared() value "trophies" and also declares its own "trophies".',
			}),
		]);
	});

	for (const [name, source] of Object.entries({
		'a read at module scope': `const first = trophies.title;\nexport function Shelf() @{\n\t<p>{first}</p>\n}\n`,
		'a read in a plain function': `function title() { return trophies.title; }\nexport function Shelf() @{\n\t<p>{title()}</p>\n}\n`,
	})) {
		test(name, async () => {
			const result = await compileOne(definition + source);
			expect(errors(result)).toEqual([
				expect.objectContaining({
					code: 'MARKLESS_SHARED_REFERENCE_OUTSIDE_COMPONENT',
					message: '"trophies" is read outside every component, where no shared() value of "trophies" exists.',
				}),
			]);
		});
	}

	test("a read inside another definition's callback, which still reaches it through a call", async () => {
		const result = await compileOne(`${definition}
export const shelf = shared(() => {
	const s = state({ size: 1 });
	return { ...s, grow() { s.size = s.size + trophies.won.length; } };
});
export function Shelf() @{
	<p>{shelf.size}</p>
}
`);
		expect(errors(result)).toEqual([
			expect.objectContaining({
				code: 'MARKLESS_SHARED_REFERENCE_OUTSIDE_COMPONENT',
				message: expect.stringContaining('inside the shared() callback of "shelf"'),
			}),
		]);
	});

	test('re-exporting the definition is not a read', async () => {
		const result = await compileOne(`${definition}
export { trophies as cabinet };
export function Shelf() @{
	<p>{trophies.title}</p>
}
`);
		expect(errors(result)).toEqual([]);
	});
});
