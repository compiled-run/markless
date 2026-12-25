import { expect, test } from 'vitest';
import { compileTsrxModule } from '../src/index.ts';
import type { CaptureAnalysisArtifact, LinkedSymbolClaimManifest } from '../src/artifacts.ts';
import { componentEdgeSymbolRoutes } from '../src/component-edge-instance.ts';
import { linkedImportedSymbolInputs } from '../src/passes/link/module-link.ts';

type Compiled = Awaited<ReturnType<typeof compileTsrxModule>>;

function claimManifest(source: string, result: Compiled): LinkedSymbolClaimManifest {
	return {
		symbols: result.symbolResolver.symbols.map((symbol) => ({
			symbolId: symbol.id,
			exportName: `export_${symbol.id.replace(/\W/g, '_')}`,
			kind: symbol.kind,
			virtualModuleId: `virtual:markless:symbol:${source}:${symbol.id}`,
		})),
	};
}

// Compiles leaf -> middle -> top, linking each parent through the module linker.
async function compileChain(shape: {
	readonly leaf: { readonly file: string; readonly source: string };
	readonly middle: { readonly file: string; readonly source: string };
	readonly top: { readonly file: string; readonly source: string };
	readonly topLeafEdgeIds: ReadonlyArray<string>;
	readonly topMiddleEdgeId: string;
	readonly middleLeafEdgeIds?: ReadonlyArray<string>;
	readonly spelling?: {
		readonly moduleIdForSource: (source: string) => string;
		readonly sourceForModuleId: (moduleId: string) => string;
	};
}) {
	const metadata = new Map<string, CaptureAnalysisArtifact>();
	const manifests = new Map<string, LinkedSymbolClaimManifest>();
	const link = (children: ReadonlyArray<{ readonly source: string; readonly edge: string }>, parent: string) =>
		linkedImportedSymbolInputs({
			children: children.map((child) => ({
				parent,
				specifier: child.source,
				source: child.source,
				externalized: false,
				componentEdgeId: child.edge,
			})),
			captureMetadataForSource: (source) => metadata.get(source),
			symbolClaimsForSource: (source) => manifests.get(source),
			claimsPublished: () => true,
			...shape.spelling,
		});
	const leaf = await compileTsrxModule({ filename: shape.leaf.file, source: shape.leaf.source, symbols: [] });
	metadata.set(shape.leaf.file, leaf.captureAnalysis);
	manifests.set(shape.leaf.file, claimManifest(shape.leaf.file, leaf));
	const middle = await compileTsrxModule({
		filename: shape.middle.file,
		source: shape.middle.source,
		symbols: link(
			(shape.middleLeafEdgeIds ?? ['component-edge:0']).map((edge) => ({ source: shape.leaf.file, edge })),
			shape.middle.file,
		).symbols,
	});
	metadata.set(shape.middle.file, middle.captureAnalysis);
	const topLinked = link(
		[
			...shape.topLeafEdgeIds.map((edge) => ({ source: shape.leaf.file, edge })),
			{ source: shape.middle.file, edge: shape.topMiddleEdgeId },
		],
		shape.top.file,
	);
	const top = await compileTsrxModule({
		filename: shape.top.file,
		source: shape.top.source,
		symbols: topLinked.symbols,
	});
	return { leaf, middle, top, topLinked };
}

test('a callback forwarded through a middle module is bound by the module that owns it', async () => {
	for (const [leafName, middleName, prop, marker, leafFile, middleFile, topFile] of [
		['Picker', 'Relay', 'onPick', '!', '/w/src/picker.tsrx', '/w/src/relay.tsrx', '/w/src/page.tsrx'],
		['Chip', 'Tray', 'onChoose', '?', '/x/parts/chip.tsrx', '/x/parts/tray.tsrx', '/x/app.tsrx'],
	] as const) {
		const { middle, top, topLinked } = await compileChain({
			leaf: {
				file: leafFile,
				source: `
export function ${leafName}({ ${prop}, label }) @{
	<button type="button" onClick={() => ${prop}('${marker}')}>{label}</button>
}
`,
			},
			middle: {
				file: middleFile,
				source: `
import { ${leafName} } from '${leafFile}';

export function ${middleName}({ ${prop} }) @{
	<div>
		<${leafName} label="inner" ${prop}={${prop}} />
	</div>
}
`,
			},
			top: {
				file: topFile,
				source: `
import { state } from '@markless/core';
import { ${leafName} } from '${leafFile}';
import { ${middleName} } from '${middleFile}';

export function Top() @{
	let direct = state(0);
	let forwarded = state('');
	<section>
		<${leafName} label="direct" ${prop}={() => (direct = direct + 1)} />
		<${middleName} ${prop}={(mark) => (forwarded = forwarded + mark)} />
	</section>
}
`,
			},
			topLeafEdgeIds: ['component-edge:0'],
			topMiddleEdgeId: 'component-edge:1',
		});
		const middleRow = middle.captureAnalysis.boundResolverRows!.find((row) =>
			row.captureSlots.some((slot) => slot.route.kind === 'passthrough-route'),
		)!;
		const republished = topLinked.symbols.find((symbol) => symbol.componentEdgeId === 'component-edge:1')!;
		expect(republished).toEqual(
			expect.objectContaining({
				id: `imported:${encodeURIComponent(middleFile)}:${middleRow.id}`,
				chunk: `virtual:markless:symbol:${leafFile}:${middleRow.baseSymbolId.replace(/^imported:[^:]*:/, '')}`,
				ownerComponentName: middleName,
			}),
		);
		const topRow = top.captureAnalysis.boundResolverRows!.find(
			(row) => row.loaderSymbolId === republished.id,
		);
		expect(topRow?.captureSlots.map((slot) => slot.route.kind)).toEqual(['callback-route']);
		expect(topRow?.instancePath).toBe(`c1:${middleRow.instancePath}`);
		expect(top.captureAnalysis.diagnostics.filter((d) => d.severity === 'error')).toEqual([]);
	}
});

test("a leaf's own function handed to a ui part, calling a callback a middle module forwards, is bound by the module that owns the callback", async () => {
	for (const [leafName, middleName, prop, family, leafFile, middleFile, topFile] of [
		['Pick', 'Filters', 'onChoose', 'select', '/w/src/pick.tsrx', '/w/src/filters.tsrx', '/w/src/page.tsrx'],
		['Choice', 'Bar', 'onPress', 'listbox', '/x/parts/choice.tsrx', '/x/parts/bar.tsrx', '/x/app.tsrx'],
	] as const) {
		const { middle, top, topLinked } = await compileChain({
			leaf: {
				file: leafFile,
				source: `
import { ${family} } from '@markless/ui';

export function ${leafName}({ name, ${prop} }) @{
	function choose(next) {
		${prop}({ name, value: next });
	}
	<${family}.root name={name} value="a" onChange={choose}>
		<span>{name}</span>
	</${family}.root>
}
`,
			},
			middle: {
				file: middleFile,
				source: `
import { ${leafName} } from '${leafFile}';

export function ${middleName}({ ${prop} }) @{
	<form>
		<${leafName} name="kind" ${prop}={${prop}} />
	</form>
}
`,
			},
			top: {
				file: topFile,
				source: `
import { state } from '@markless/core';
import { ${middleName} } from '${middleFile}';

export function Top() @{
	let last = state('');
	function chose(press) {
		last = press.value;
	}
	<main>
		<${middleName} ${prop}={chose} />
		<output>{last}</output>
	</main>
}
`,
			},
			topLeafEdgeIds: [],
			topMiddleEdgeId: 'component-edge:0',
		});
		const middleRow = middle.captureAnalysis.boundResolverRows!.find((row) =>
			row.captureSlots.some((slot) => slot.route.kind === 'passthrough-route'),
		)!;
		expect(middleRow).toBeDefined();
		const republished = topLinked.symbols.find(
			(symbol) => symbol.id === `imported:${encodeURIComponent(middleFile)}:${middleRow.id}`,
		);
		expect(republished?.captureSymbol?.kind).toBe('callback-prop');
		const topRow = top.captureAnalysis.boundResolverRows!.find(
			(row) => row.loaderSymbolId === republished!.id,
		);
		expect(topRow?.captureSlots.map((slot) => slot.route.kind)).toEqual([
			'callback-route',
			'compiler-known-constant',
		]);
		expect(top.captureAnalysis.diagnostics.filter((d) => d.severity === 'error')).toEqual([]);
	}
});

test('a forwarded claim that also reads the middle module state reads it under the middle instance', async () => {
	const { middle, top } = await compileChain({
		leaf: {
			file: '/w/src/leaf.tsrx',
			source: `
export function Leaf({ onPick, label }) @{
	<button type="button" onClick={() => onPick(label)}>{label}</button>
}
`,
		},
		middle: {
			file: '/w/src/holder.tsrx',
			source: `
import { state } from '@markless/core';
import { Leaf } from '/w/src/leaf.tsrx';

export function Holder({ onPick }) @{
	let label = state('held');
	<Leaf label={label} onPick={onPick} />
}
`,
		},
		top: {
			file: '/w/src/top.tsrx',
			source: `
import { Holder } from '/w/src/holder.tsrx';

export function Top() @{
	<Holder onPick={(mark) => console.log(mark)} />
}
`,
		},
		topLeafEdgeIds: [],
		topMiddleEdgeId: 'component-edge:0',
	});
	const middleRead = middle.captureAnalysis
		.boundResolverRows!.flatMap((row) => row.captureSlots)
		.find((slot) => slot.route.kind === 'graph-reference')!.route as { readonly graphNodeId: string };
	const topRow = top.captureAnalysis.boundResolverRows!.find((row) =>
		row.captureSlots.some((slot) => slot.route.kind === 'callback-route'),
	)!;
	expect(
		topRow.captureSlots.flatMap((slot) =>
			slot.route.kind === 'graph-reference' ? [slot.route.graphNodeId] : [],
		),
	).toEqual([`c0:${middleRead.graphNodeId}`]);
});

test('a member of a prop the top module forwards keeps its field when the middle module passes it on', async () => {
	for (const [leaf, middle, top, prop, field, outer] of [
		['Badge', 'Heading', 'Job', 'state', 'state', 'job'],
		['Tag', 'Title', 'Card', 'tone', 'kind', 'item'],
	] as const) {
		const files = { leaf: `/w/src/${leaf}.tsrx`, middle: `/w/src/${middle}.tsrx`, top: `/w/src/${top}.tsrx` };
		const { middle: middleResult, top: topResult, topLinked } = await compileChain({
			leaf: {
				file: files.leaf,
				source: `
const words = { a: 'A', b: 'B' };

export function ${leaf}({ ${prop} }) @{
	<span data-value={${prop}}>{words[${prop}]}</span>
}
`,
			},
			middle: {
				file: files.middle,
				source: `
import { ${leaf} } from '${files.leaf}';

export function ${middle}({ ${outer} }) @{
	<header>
		<${leaf} ${prop}={${outer}.${field}} />
	</header>
}
`,
			},
			top: {
				file: files.top,
				source: `
import { ${middle} } from '${files.middle}';

export function ${top}({ ${outer} }) @{
	<article>
		<${middle} ${outer}={${outer}} />
	</article>
}
`,
			},
			topLeafEdgeIds: [],
			topMiddleEdgeId: 'component-edge:0',
		});
		const middleRoutes = middleResult.captureAnalysis
			.boundResolverRows!.flatMap((row) => row.captureSlots)
			.map((slot) => slot.route);
		expect(middleRoutes).toContainEqual(
			expect.objectContaining({ kind: 'passthrough-route', propName: outer, path: [field] }),
		);
		const republishedIds = new Set(
			topLinked.symbols.filter((symbol) => symbol.id.includes('bound')).map((symbol) => symbol.id),
		);
		const topRoutes = topResult.captureAnalysis
			.boundResolverRows!.filter((row) => row.loaderSymbolId && republishedIds.has(row.loaderSymbolId))
			.flatMap((row) => row.captureSlots.map((slot) => slot.route));
		expect(topRoutes.length).toBeGreaterThan(0);
		for (const route of topRoutes)
			expect(route).toEqual(expect.objectContaining({ kind: 'passthrough-route', propName: outer, path: [field] }));
	}
});

test('a forwarded claim that also runs a middle module callback is bound by the top module, which asks for that callback under the middle instance', async () => {
	const { middle, top } = await compileChain({
		leaf: {
			file: '/w/src/pair.tsrx',
			source: `
export function Pair({ onPick, onDone }) @{
	<button type="button" onClick={() => { onPick('a'); onDone(); }}>pair</button>
}
`,
		},
		middle: {
			file: '/w/src/pairs.tsrx',
			source: `
import { state } from '@markless/core';
import { Pair } from '/w/src/pair.tsrx';

export function Pairs({ onPick }) @{
	let done = state(0);
	<Pair onPick={onPick} onDone={() => (done = done + 1)} />
}
`,
		},
		top: {
			file: '/w/src/top.tsrx',
			source: `
import { Pairs } from '/w/src/pairs.tsrx';

export function Top() @{
	<Pairs onPick={(mark) => console.log(mark)} />
}
`,
		},
		topLeafEdgeIds: [],
		topMiddleEdgeId: 'component-edge:0',
	});
	const own = middle.symbolResolver.symbols.find((symbol) => symbol.kind === 'callback-prop')!;
	const routes = top.captureAnalysis
		.boundResolverRows!.flatMap((row) => row.captureSlots)
		.flatMap(({ route }) => (route.kind === 'callback-route' ? [route.callbackSymbolId] : []));
	expect(routes).toHaveLength(2);
	expect(routes).toContain(`c0:${own.id}`);
	expect(top.captureAnalysis.diagnostics.filter((d) => d.severity === 'error')).toEqual([]);
});

test('claim ids spell sources through the caller spelling and still bind republished rows', async () => {
	const root = '/checkout/app/';
	const { middle, top, topLinked } = await compileChain({
		leaf: {
			file: `${root}src/picker.tsrx`,
			source: `
export function Picker({ onPick, label }) @{
	<button type="button" onClick={() => onPick('!')}>{label}</button>
}
`,
		},
		middle: {
			file: `${root}src/relay.tsrx`,
			source: `
import { Picker } from '${root}src/picker.tsrx';

export function Relay({ onPick }) @{
	<div><Picker label="inner" onPick={onPick} /></div>
}
`,
		},
		top: {
			file: `${root}src/page.tsrx`,
			source: `
import { state } from '@markless/core';
import { Relay } from '${root}src/relay.tsrx';

export function Top() @{
	let forwarded = state('');
	<section><Relay onPick={(mark) => (forwarded = forwarded + mark)} /></section>
}
`,
		},
		topLeafEdgeIds: [],
		topMiddleEdgeId: 'component-edge:0',
		spelling: {
			moduleIdForSource: (source) => source.slice(root.length),
			sourceForModuleId: (moduleId) => `${root}${moduleId}`,
		},
	});
	const middleRow = middle.captureAnalysis.boundResolverRows!.find((row) =>
		row.captureSlots.some((slot) => slot.route.kind === 'passthrough-route'),
	)!;
	const republished = topLinked.symbols.find((symbol) => symbol.componentEdgeId === 'component-edge:0')!;
	expect(republished.id).toBe(`imported:${encodeURIComponent('src/relay.tsrx')}:${middleRow.id}`);
	expect(republished.chunk).toContain(`${root}src/picker.tsrx`);
	expect(JSON.stringify(topLinked.symbols.map((symbol) => symbol.id))).not.toContain('checkout');
	expect(top.captureAnalysis.diagnostics.filter((d) => d.severity === 'error')).toEqual([]);
});

test('an async recipe reading a prop its middle module forwards is bound by the module that owns the value', async () => {
	for (const [leafName, middleName, prop, leafFile, middleFile, topFile, row] of [
		[
			'Detail',
			'List',
			'reload',
			'/w/src/detail.tsrx',
			'/w/src/list.tsrx',
			'/w/src/page.tsrx',
			false,
		],
		[
			'Quote',
			'Board',
			'round',
			'/x/parts/quote.tsrx',
			'/x/parts/board.tsrx',
			'/x/app.tsrx',
			true,
		],
	] as const) {
		const placed = `<${leafName} id="a" ${prop}={${prop}} />`;
		const { middle, top, topLinked } = await compileChain({
			leaf: {
				file: leafFile,
				source: `
import { computed } from '@markless/core';

export function ${leafName}({ id, ${prop} }) @{
	const text = computed(async () => await Promise.resolve(id + ${prop}));
	<p>
		@try {
			<span>{text}</span>
		} @pending {
			<span>wait</span>
		}
	</p>
}
`,
			},
			middle: {
				file: middleFile,
				source: `
import { state } from '@markless/core';
import { ${leafName} } from '${leafFile}';

export function ${middleName}({ ${prop} }) @{
	let open = state(['a']);
	<div>
		${row ? `@for (const key of open; key key) {\n\t\t\t${placed}\n\t\t}` : placed}
	</div>
}
`,
			},
			top: {
				file: topFile,
				source: `
import { state } from '@markless/core';
import { ${middleName} } from '${middleFile}';

export function Top() @{
	let ${prop} = state(0);
	<section>
		<button onClick={() => ${prop}++}>again</button>
		<${middleName} ${prop}={${prop}} />
	</section>
}
`,
			},
			topLeafEdgeIds: [],
			topMiddleEdgeId: 'component-edge:0',
		});
		const middleRow = middle.captureAnalysis.boundResolverRows!.find((candidate) =>
			candidate.captureSlots.some((slot) => slot.route.kind === 'passthrough-route'),
		)!;
		expect(middleRow).toBeDefined();
		const republished = topLinked.symbols.find(
			(symbol) => symbol.componentEdgeId === 'component-edge:0',
		);
		expect(republished?.id).toBe(`imported:${encodeURIComponent(middleFile)}:${middleRow.id}`);
		const topRow = top.captureAnalysis.boundResolverRows!.find(
			(candidate) => candidate.loaderSymbolId === republished!.id,
		);
		expect(
			topRow?.captureSlots.flatMap((slot) =>
				slot.route.kind === 'graph-reference' ? [slot.route.graphNodeId] : [],
			),
		).toEqual([`state:${prop}`]);
		expect(top.captureAnalysis.diagnostics.filter((d) => d.severity === 'error')).toEqual([]);
	}
});

test('a value a leaf module hands on to its own inner component reaches it through a middle module', async () => {
	for (const [outer, inner, middleName, prop, leafFile, middleFile, topFile] of [
		['Group', 'GroupRow', 'Queue', 'selectedKey', '/w/src/rows.tsrx', '/w/src/queue.tsrx', '/w/src/page.tsrx'],
		['Panel', 'PanelLine', 'Board', 'current', '/x/parts/panel.tsrx', '/x/parts/board.tsrx', '/x/app.tsrx'],
	] as const) {
		const { leaf, top, topLinked } = await compileChain({
			leaf: {
				file: leafFile,
				source: `
export function ${outer}({ ${prop} }) @{
	<section>
		<${inner} ${prop}={${prop}} />
	</section>
}

function ${inner}({ ${prop} }) @{
	<p data-on={${prop} === 'y' ? 'yes' : 'no'}>{${prop}}</p>
}
`,
			},
			middle: {
				file: middleFile,
				source: `
import { ${outer} } from '${leafFile}';

export function ${middleName}({ ${prop} }) @{
	<div>
		<${outer} ${prop}={${prop}} />
	</div>
}
`,
			},
			top: {
				file: topFile,
				source: `
import { state } from '@markless/core';
import { ${middleName} } from '${middleFile}';

export function Top() @{
	let chosen = state(null);
	<main>
		<button type="button" onClick={() => (chosen = 'y')}>y</button>
		<${middleName} ${prop}={chosen} />
	</main>
}
`,
			},
			topLeafEdgeIds: [],
			topMiddleEdgeId: 'component-edge:0',
		});
		const derive = leaf.captureAnalysis.extractedSymbols.find((symbol) => symbol.kind === 'sync-computed-derive')!;
		const republished = topLinked.symbols.find((symbol) => symbol.captureSymbol?.kind === 'sync-computed-derive');
		expect(republished?.chunk).toBe(`virtual:markless:symbol:${leafFile}:${derive.symbolId}`);
		const topRow = top.captureAnalysis.boundResolverRows!.find((row) => row.loaderSymbolId === republished!.id);
		expect(topRow?.captureSlots.map((slot) => slot.route)).toEqual([
			expect.objectContaining({ kind: 'graph-reference', graphNodeId: 'state:chosen', path: [] }),
		]);
		expect(top.captureAnalysis.diagnostics.filter((d) => d.severity === 'error')).toEqual([]);
	}
});

test('an async recipe reading a prop that a row item hands its middle module stays with the middle module', async () => {
	const { topLinked, top } = await compileChain({
		leaf: {
			file: '/w/src/figure.tsrx',
			source: `
import { computed } from '@markless/core';

export function Figure({ range, reload }) @{
	const value = computed(async () => await Promise.resolve(range + reload));
	<p>
		@try {
			<span>{value}</span>
		} @pending {
			<span>wait</span>
		}
	</p>
}
`,
		},
		middle: {
			file: '/w/src/board.tsrx',
			source: `
import { state } from '@markless/core';
import { Figure } from '/w/src/figure.tsrx';

export function Board({ reload }) @{
	let range = state('7d');
	<Figure range={range} reload={reload} />
}
`,
		},
		top: {
			file: '/w/src/card.tsrx',
			source: `
import { computed, state } from '@markless/core';
import { Board } from '/w/src/board.tsrx';

export function Card() @{
	let run = state(0);
	let reload = state(0);
	const runs = computed(() => [{ run, reload }]);
	<div>
		@for (const item of runs; key item.run) {
			<Board reload={item.reload} />
		}
	</div>
}
`,
		},
		topLeafEdgeIds: [],
		topMiddleEdgeId: 'component-edge:0',
	});
	const republished = topLinked.symbols.find(
		(symbol) => symbol.componentEdgeId === 'component-edge:0',
	);
	expect(republished).toBeDefined();
	expect(
		top.captureAnalysis.boundResolverRows?.find(
			(row) => row.loaderSymbolId === republished!.id,
		),
	).toBeUndefined();
	expect(top.captureAnalysis.diagnostics.filter((d) => d.severity === 'error')).toEqual([]);
});

test('a callback a middle module forwards into its keyed rows is bound by the module that owns it', async () => {
	for (const [leafName, middleName, prop, leafFile, middleFile, topFile] of [
		['ItemRow', 'ItemList', 'onOpen', '/w/src/item-row.tsrx', '/w/src/item-list.tsrx', '/w/src/page.tsrx'],
		['Card', 'Lane', 'onChoose', '/x/parts/card.tsrx', '/x/parts/lane.tsrx', '/x/board.tsrx'],
	] as const) {
		const { middle, top, topLinked } = await compileChain({
			leaf: {
				file: leafFile,
				source: `
export function ${leafName}({ entry, ${prop} }) @{
	<li onClick={() => ${prop}(entry)}>{entry.name}</li>
}
`,
			},
			middle: {
				file: middleFile,
				source: `
import { ${leafName} } from '${leafFile}';

export function ${middleName}({ entries, ${prop} }) @{
	<ul>
		@for (const entry of entries; key entry.id) {
			<${leafName} entry={entry} ${prop}={${prop}} />
		}
	</ul>
}
`,
			},
			top: {
				file: topFile,
				source: `
import { state } from '@markless/core';
import { ${middleName} } from '${middleFile}';

export function Top() @{
	const entries = [{ id: 'a', name: 'Alpha' }, { id: 'b', name: 'Beta' }];
	let picked = state('');
	<section>
		<${middleName} entries={entries} ${prop}={(entry) => (picked = entry.name)} />
		<p>{picked}</p>
	</section>
}
`,
			},
			topLeafEdgeIds: [],
			topMiddleEdgeId: 'component-edge:0',
		});
		const middleRow = middle.captureAnalysis.boundResolverRows!.find((row) =>
			row.captureSlots.some((slot) => slot.route.kind === 'passthrough-route'),
		)!;
		expect(middleRow.captureSlots.map((slot) => slot.route.kind).sort()).toEqual([
			'passthrough-route',
			'row-local',
		]);
		const republished = topLinked.symbols.find((symbol) => symbol.componentEdgeId === 'component-edge:0');
		expect(republished?.id).toBe(`imported:${encodeURIComponent(middleFile)}:${middleRow.id}`);
		const topRow = top.captureAnalysis.boundResolverRows!.find(
			(row) => row.loaderSymbolId === republished!.id,
		);
		expect(topRow?.captureSlots.map((slot) => slot.route.kind).sort()).toEqual([
			'callback-route',
			'row-local',
		]);
		expect(topRow?.instancePath).toBe(`c0:${middleRow.instancePath}`);
		expect(top.captureAnalysis.diagnostics.filter((d) => d.severity === 'error')).toEqual([]);
	}
});

test("a callback handed on into the keyed rows of a module's second component is bound by its composer", async () => {
	const { top } = await compileChain({
		leaf: {
			file: '/w/src/choice.tsrx',
			source: `
export function Choice({ id, onPick }) @{
	<button type="button" onClick={() => onPick(id)}>{id}</button>
}
`,
		},
		middle: {
			file: '/w/src/choices.tsrx',
			source: `
import { Choice } from '/w/src/choice.tsrx';

export function Lead() @{
	<b><Choice id="lead" onPick={() => {}} /></b>
}

export function Choices({ items, onPick }) @{
	<ul>
		@for (const item of items; key item.id) {
			<li><Choice id={item.id} onPick={onPick} /></li>
		}
	</ul>
}
`,
		},
		top: {
			file: '/w/src/page.tsrx',
			source: `
import { state } from '@markless/core';
import { Choices } from '/w/src/choices.tsrx';

export function Top() @{
	let log = state('');
	let items = state([{ id: 'a' }]);
	<main><Choices items={items} onPick={(id) => (log = log + id)} /><p>{log}</p></main>
}
`,
		},
		topLeafEdgeIds: [],
		middleLeafEdgeIds: ['component-edge:0', 'component-edge:1'],
		topMiddleEdgeId: 'component-edge:0',
	});
	const rows = top.captureAnalysis.boundResolverRows!.filter((row) =>
		row.captureSlots.some((slot) => slot.route.kind === 'callback-route'),
	);
	expect(rows.map((row) => row.captureSlots.map((slot) => slot.route.kind).sort())).toEqual([
		['callback-route', 'row-local'],
	]);
});

test("the edge to a middle module routes the row it answers for a forwarded callback to the composer's row", async () => {
	for (const [leafName, middleName, outerProp, innerProp, leafFile, middleFile, topFile] of [
		[
			'Panel',
			'List',
			'onSave',
			'onSave',
			'/w/src/panel.tsrx',
			'/w/src/list.tsrx',
			'/w/src/page.tsrx',
		],
		[
			'Slot',
			'Tray',
			'onTake',
			'onPress',
			'/x/parts/slot.tsrx',
			'/x/parts/tray.tsrx',
			'/x/app.tsrx',
		],
	] as const) {
		const { middle, top } = await compileChain({
			leaf: {
				file: leafFile,
				source: `
export function ${leafName}({ item, ${innerProp} }) @{
	<button type="button" onClick={() => ${innerProp}(item)}>{item}</button>
}
`,
			},
			middle: {
				file: middleFile,
				source: `
import { ${leafName} } from '${leafFile}';

export function ${middleName}({ items, ${outerProp} }) @{
	<div>
		@for (const item of items; key item) {
			<${leafName} item={item} ${innerProp}={${outerProp}} />
		}
	</div>
}
`,
			},
			top: {
				file: topFile,
				source: `
import { state } from '@markless/core';
import { ${middleName} } from '${middleFile}';

export function Top() @{
	let last = state('');
	<main>
		<${middleName} items={['a', 'b']} ${outerProp}={(item) => (last = item)} />
		<p>{last}</p>
	</main>
}
`,
			},
			topLeafEdgeIds: [],
			topMiddleEdgeId: 'component-edge:0',
		});
		const middleRow = middle.captureAnalysis.boundResolverRows!.find((row) =>
			row.captureSlots.some((slot) => slot.route.kind === 'passthrough-route'),
		)!;
		const topRow = top.captureAnalysis.boundResolverRows!.find((row) =>
			row.captureSlots.some((slot) => slot.route.kind === 'callback-route'),
		)!;
		const [route] = componentEdgeSymbolRoutes(top, undefined);
		expect(route).toEqual(
			expect.objectContaining({
				prefix: 'c0:',
				forwardedSymbols: { [middleRow.id]: topRow.id },
			}),
		);
		expect(route?.boundSymbols).toBeUndefined();
	}
});

test('a value handed on by a middle module is named under the component of the top module that holds it', async () => {
	const { top } = await compileChain({
		leaf: {
			file: '/w/src/toggle.tsrx',
			source: `
export function Toggle({ on, report }) @{
	<button type="button" onClick={() => report(on)}>toggle</button>
}
`,
		},
		middle: {
			file: '/w/src/holder.tsrx',
			source: `
import { Toggle } from './toggle.tsrx';
export function Holder({ on, report }) @{
	<div><Toggle on={on} report={report} /></div>
}
`,
		},
		top: {
			file: '/w/src/page.tsrx',
			source: `
import { state } from '@markless/core';
import { Holder } from './holder.tsrx';
export default function Page() @{
	<main><Owner /></main>
}
function Owner() @{
	let asking = state(false);
	<section><Holder on={asking} report={(value) => { asking = !value; }} /></section>
}
`,
		},
		topLeafEdgeIds: [],
		topMiddleEdgeId: 'component-edge:1',
	});
	const routes = top.boundSymbolResolver.rows.flatMap((row) =>
		row.captureSlots.flatMap((slot) => (slot.route.kind === 'graph-reference' ? [slot.route.graphNodeId] : [])),
	);
	expect(routes).toContain('c0:state:asking');
	expect(routes).not.toContain('state:asking');
});
