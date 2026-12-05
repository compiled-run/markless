import { expect, test } from 'vitest';
import { collectTsrxModuleDiagnostics, type CompileTsrxModuleResult } from '../src/index.ts';
import { parseModule } from '../src/js-ast.ts';
import { compileTsrxModulesWithInterfaces } from './multi-module-compile-support.ts';

// A storage() declared in an app-wide shared() factory is a member of the shared value: one
// page-wide node per key, read and written through the instance from any file.

function errorCodes(compiled: CompileTsrxModuleResult): string[] {
	return collectTsrxModuleDiagnostics(compiled)
		.filter((diagnostic) => diagnostic.severity === 'error')
		.map((diagnostic) => diagnostic.code);
}

function slotResidue(compiled: CompileTsrxModuleResult, componentName: string) {
	return compiled.renderData.chunks
		.find((chunk) => chunk.id === `template:${componentName}`)
		?.slots.flatMap((slot) => ('residue' in slot ? [slot.residue] : []));
}

const attic = {
	filename: 'src/attic.tsrx',
	importSource: './attic.tsrx',
	source: `import { shared, storage } from '@markless/core';

export const atticState = shared(() => {
	let lamp = storage('claims-attic', 'off');
	return { lamp, flip() { lamp = lamp === 'on' ? 'off' : 'on'; } };
}, { scope: 'app' });
`,
};

test('a storage() in an app-wide factory is a member read and written through the instance from other files', async () => {
	const [definition, reader, writer] = await compileTsrxModulesWithInterfaces([
		attic,
		{
			filename: 'src/Reader.tsrx',
			source: `import { atticState } from './attic.tsrx';
export function Reader() @{
	const attic = atticState();
	<p>{attic.lamp}</p>
}
`,
		},
		{
			filename: 'src/Writer.tsrx',
			source: `import { atticState } from './attic.tsrx';
export function Writer() @{
	const attic = atticState();
	<div>
		<button onClick={() => (attic.lamp = 'on')}>On</button>
		<button onClick={() => attic.flip()}>Flip</button>
	</div>
}
`,
		},
	]);

	expect(errorCodes(definition!)).toEqual([]);
	expect(errorCodes(reader!)).toEqual([]);
	expect(errorCodes(writer!)).toEqual([]);

	expect(definition!.moduleGraphInterface.sharedDefinitions?.[0]).toMatchObject({
		definition: {
			returnProperties: [
				{ kind: 'graph', name: 'lamp', graphNodeId: 'storage:claims-attic', path: [] },
				{ kind: 'method', name: 'flip' },
			],
		},
		graphBindings: [
			{
				id: 'storage:claims-attic',
				sharedDefinitionId: 'shared:src/attic.tsrx#atticState',
				storage: { key: 'claims-attic' },
				initialValue: 'off',
			},
		],
	});

	expect(slotResidue(reader!, 'Reader')).toContainEqual({
		kind: 'graph-read',
		graphNodeId: 'storage:claims-attic',
		path: [],
	});
	for (const page of [reader!, writer!]) {
		expect(page.protocolState.storage).toEqual([
			{ graphNodeId: 'storage:claims-attic', key: 'claims-attic' },
		]);
	}
	expect(definition!.protocolState.storage ?? []).toEqual([]);
	expect(writer!.stateLowering.writes.map((write) => write.graphNodeId)).toEqual([
		'storage:claims-attic',
		'storage:claims-attic',
	]);
});

test('a derived key beside state(), read only through a factory computed and an expression, still ships the saved value', async () => {
	const [, panel] = await compileTsrxModulesWithInterfaces([
		{
			filename: 'lib/prefs.tsrx',
			importSource: '../lib/prefs.tsrx',
			source: `import { computed, shared, state, storage } from '@markless/core';

export const prefs = shared(() => {
	const counts = state({ visits: 0 });
	let tone = storage('quiet');
	const isLoud = computed(() => tone === 'loud');
	return { ...counts, tone, isLoud, shout() { tone = 'loud'; } };
});
`,
		},
		{
			filename: 'pages/panel.tsrx',
			source: `import { prefs } from '../lib/prefs.tsrx';
export default function Panel() @{
	const p = prefs();
	<section data-loud={p.isLoud} onClick={() => p.shout()}>{p.tone + ' ' + p.visits}</section>
}
`,
		},
	]);

	expect(errorCodes(panel!)).toEqual([]);
	expect(panel!.protocolState.storage).toEqual([
		{ graphNodeId: 'storage:markless:tone', key: 'markless:tone' },
	]);
	expect(
		panel!.semanticGraph.graphBindings.find((binding) => binding.name === 'isLoud')?.dependencies,
	).toEqual([expect.objectContaining({ graphNodeId: 'storage:markless:tone' })]);
});

test('the same key in a factory and in a plain component storage() is one node', async () => {
	const [, page] = await compileTsrxModulesWithInterfaces([
		attic,
		{
			filename: 'src/Page.tsrx',
			source: `import { storage } from '@markless/core';
import { atticState } from './attic.tsrx';
export function Badge() @{
	let mine = storage('claims-attic', 'off');
	<b onClick={() => (mine = 'on')}>{mine}</b>
}
export function Page() @{
	const attic = atticState();
	<p>{attic.lamp}</p>
}
`,
		},
	]);

	expect(errorCodes(page!)).toEqual([]);
	expect(slotResidue(page!, 'Badge')).toContainEqual(
		expect.objectContaining({ graphNodeId: 'storage:claims-attic' }),
	);
	expect(slotResidue(page!, 'Page')).toContainEqual(
		expect.objectContaining({ graphNodeId: 'storage:claims-attic' }),
	);
	expect(page!.protocolState.storage).toEqual([
		{ graphNodeId: 'storage:claims-attic', key: 'claims-attic' },
	]);
});

test('two definitions whose stored members share a local name render in one server module', async () => {
	const [, , page] = await compileTsrxModulesWithInterfaces([
		{
			filename: 'src/left.tsrx',
			importSource: './left.tsrx',
			source: `import { shared, storage } from '@markless/core';
export const left = shared(() => {
	let side = storage('left-side', 'a');
	return { side };
});
`,
		},
		{
			filename: 'src/right.tsrx',
			importSource: './right.tsrx',
			source: `import { shared, storage } from '@markless/core';
export const right = shared(() => {
	let side = storage('right-side', 'b');
	return { side };
});
`,
		},
		{
			filename: 'src/Both.tsrx',
			source: `import { left } from './left.tsrx';
import { right } from './right.tsrx';
export function Both() @{
	const l = left();
	const r = right();
	<p>{l.side}{r.side}</p>
}
`,
		},
	]);

	expect(errorCodes(page!)).toEqual([]);
	expect(() =>
		parseModule(page!.publicRenderModule.ssrModuleSource!, 'src/Both.ssr.js'),
	).not.toThrow();
	expect(page!.protocolState.storage?.map((record) => record.key).sort()).toEqual([
		'left-side',
		'right-side',
	]);
});

test('a storage() in a subtree or container factory is refused where it is declared', async () => {
	for (const scope of ['subtree', 'container']) {
		const [compiled] = await compileTsrxModulesWithInterfaces([
			{
				filename: 'src/menu.tsrx',
				source: `import { shared, storage } from '@markless/core';
export const menu = shared(() => {
	let pinned = storage('menu-pinned', 'no');
	return { pinned };
}, { scope: '${scope}' });
export function Menu() @{
	const m = menu();
	<nav>{m.pinned}</nav>
}
`,
			},
		]);
		const refused = collectTsrxModuleDiagnostics(compiled!).find(
			(diagnostic) => diagnostic.code === 'MARKLESS_SHARED_STORAGE_SCOPE',
		);

		expect(refused).toMatchObject({
			severity: 'error',
			message: `shared() "menu" has scope "${scope}" and declares storage("menu-pinned").`,
			primarySpan: { filename: 'src/menu.tsrx' },
		});
	}
});

test('a component body cannot seed a stored member', async () => {
	const [, page] = await compileTsrxModulesWithInterfaces([
		attic,
		{
			filename: 'src/Seeder.tsrx',
			source: `import { atticState } from './attic.tsrx';
export function Seeder() @{
	const attic = atticState();
	attic.lamp = 'on';
	<p>{attic.lamp}</p>
}
`,
		},
	]);

	expect(errorCodes(page!)).toContain('MARKLESS_SHARED_STORAGE_SEED');
});

test('a body seed is refused even when the file also declares the key with a plain storage()', async () => {
	const [, page] = await compileTsrxModulesWithInterfaces([
		attic,
		{
			filename: 'src/Mixed.tsrx',
			source: `import { storage } from '@markless/core';
import { atticState } from './attic.tsrx';
export function Badge() @{
	let mine = storage('claims-attic', 'off');
	<b>{mine}</b>
}
export function Seeder() @{
	const room = atticState();
	room.lamp = 'on';
	<p>{room.lamp}</p>
}
`,
		},
	]);

	expect(errorCodes(page!)).toContain('MARKLESS_SHARED_STORAGE_SEED');
});
