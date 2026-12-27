import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { expect, test } from 'vitest';
import { PROTOCOL_EVENT_ACTION_KIND, PROTOCOL_VISIBLE_EVENT_NAME } from '@markless/serializer';
import { LEAN_DISPATCH_MARKER_MODULES } from '../src/lean-dispatch-modules.ts';
import { createRuntimeDemandMap } from '../src/passes/runtime-demand-map.ts';

test('external delegation is an explicit runtime-demand no-op', () => {
	const result = createRuntimeDemandMap({
		symbolResolver: {
			passId: 'symbol-resolver',
			dynamicImportOwner: 'generated-symbol-resolver',
			syncPolicies: [],
			diagnostics: [],
			symbols: [],
		},
		symbolModules: { passId: 'symbol-modules', modules: [], diagnostics: [] },
		publicRenderModule: {
			passId: 'public-render-module',
			moduleSource: '',
			ssrModuleSource: '',
			rootExportName: null,
			ssrExportName: null,
			diagnostics: [],
		},
		protocolView: {
			version: 1,
			locators: [],
			behaviors: [],
			elementHandles: [],
			branches: [],
			keyedRepeats: [],
			events: [
				{
					hostNodeId: 'router:link',
					eventName: 'click',
					symbolIds: [],
					action: {
						kind: PROTOCOL_EVENT_ACTION_KIND.externalDelegate,
						owner: 'router',
					},
				},
			],
			domUpdates: [],
			asyncBoundaries: [],
		},
		protocolState: { version: 1, cells: [], computed: [] },
	} as never, 'prerender');

	expect(result.recordKinds).toContainEqual({
		kind: PROTOCOL_EVENT_ACTION_KIND.externalDelegate,
		replaced: false,
	}, 'prerender');
	expect(result.payloadRecords).toEqual([
		expect.objectContaining({
			kind: PROTOCOL_EVENT_ACTION_KIND.externalDelegate,
			runtimeModuleIds: [],
		}),
	]);
	expect(result.actions).toEqual([
		expect.objectContaining({
			recordKind: PROTOCOL_EVENT_ACTION_KIND.externalDelegate,
			recordKinds: [PROTOCOL_EVENT_ACTION_KIND.externalDelegate],
			payloadRecordIds: ['external-delegate:router:link:click'],
			runtimeModuleIds: [],
		}),
	]);
});

test('scalar routing is explicit for plain SSR and prerender classes', () => {
	const input = {
		symbolResolver: {
			passId: 'symbol-resolver',
			dynamicImportOwner: 'generated-symbol-resolver',
			syncPolicies: [],
			diagnostics: [],
			symbols: [
				{
					id: 'symbol:click',
					kind: 'event-handler',
					source: '() => count++',
					parameters: [],
					reads: [],
					writes: [
						{
							source: 'count',
							graphNodeId: 'state:count',
							path: [],
							operation: 'update',
							updateOperator: '++',
							prefix: false,
						},
					],
				},
				{
					id: 'symbol:text',
					kind: 'dom-update',
					source: 'count',
					graphNodeId: 'state:count',
					path: [],
					target: { kind: 'text' },
				},
			],
		} as never,
		symbolModules: { passId: 'symbol-modules', modules: [], diagnostics: [] },
		publicRenderModule: {
			passId: 'public-render-module',
			moduleSource: '',
			ssrModuleSource: '',
			rootExportName: null,
			ssrExportName: null,
			diagnostics: [],
		},
		protocolView: {
			version: 1,
			locators: [],
			behaviors: [],
			elementHandles: [],
			branches: [],
			keyedRepeats: [],
			events: [
				{ hostNodeId: 'host:button', eventName: 'click', symbolIds: ['symbol:click'] },
			],
			domUpdates: [
				{
					hostNodeId: 'host:output',
					graphNodeId: 'state:count',
					path: [],
					symbolId: 'symbol:text',
					target: { kind: 'text' },
				},
			],
			asyncBoundaries: [],
		} as never,
		protocolState: { version: 1, cells: [], computed: [] },
	} as const;
	const prerender = createRuntimeDemandMap(input as never, 'prerender');
	const plainSsr = createRuntimeDemandMap(input as never, 'plain-ssr');

	expect(prerender.recordKinds.every((record) => record.replaced === false)).toBe(true);
	expect(prerender.actions[0]?.plan).toBeUndefined();
	expect(prerender.payloadRecords[0]?.runtimeModuleIds).toEqual(
		expect.arrayContaining(['web/resume-runtime', 'web/payload-resume']),
	);
	for (const moduleId of [
		'web/fns/scalar-specialized',
		'web/fns/write-scalar',
		'web/fns/update-text',
		'web/event-only-lean/row',
		'web/event-only-lean/lean-shared',
	]) {
		expect(prerender.unknownRecordModuleIds).not.toContain(moduleId);
	}

	expect(plainSsr.recordKinds).toContainEqual({ kind: 'event', replaced: true });
	expect(plainSsr.recordKinds).toContainEqual({ kind: 'dom-update', replaced: true });
	expect(plainSsr.actions[0]?.plan).toMatchObject({
		version: 1,
		kind: 'scalar',
		symbolId: 'symbol:click',
		cell: 'state:count',
	});
	expect(plainSsr.payloadRecords[0]?.runtimeModuleIds).toEqual(
		expect.arrayContaining([
			'web/fns/dom-order',
			'web/fns/scalar-specialized',
			'web/fns/write-scalar',
			'web/fns/update-text',
		]),
	);
});

test('callback capture writes close over DOM and async subscribers and disable scalar plans', () => {
	const result = createRuntimeDemandMap({
		symbolResolver: {
			passId: 'symbol-resolver',
			dynamicImportOwner: 'generated-symbol-resolver',
			syncPolicies: [],
			diagnostics: [],
			symbols: [
				{
					id: 'symbol:child',
					kind: 'event-handler',
					source: '() => onSave()',
					parameters: [],
					reads: [],
					writes: [],
				},
				{
					id: 'symbol:parent',
					kind: 'callback-prop',
					source: '() => count++',
					parameters: [],
					reads: [],
					writes: [
						{
							source: 'count',
							graphNodeId: 'state:count',
							path: [],
							operation: 'update',
							updateOperator: '++',
							prefix: false,
						},
					],
				},
			],
		} as never,
		captureAnalysis: {
			passId: 'capture-analysis',
			diagnostics: [],
			boundResolverRows: [],
			extractedSymbols: [
				{
					symbolId: 'symbol:child',
					kind: 'event-handler',
					source: '() => onSave()',
					captureSlots: [
						{
							id: 'slot:onSave',
							bindingId: 'binding:onSave',
							source: 'onSave',
							owner: {},
							path: [],
							routes: [
								{
									kind: 'callback-route',
									componentEdgeId: 'edge:0',
									callbackSymbolId: 'symbol:parent',
								},
							],
						},
					],
				},
			],
		},
		symbolModules: { passId: 'symbol-modules', modules: [], diagnostics: [] },
		publicRenderModule: {
			passId: 'public-render-module',
			moduleSource: '',
			ssrModuleSource: '',
			rootExportName: null,
			ssrExportName: null,
			diagnostics: [],
		},
		protocolView: {
			version: 1,
			locators: [],
			behaviors: [],
			elementHandles: [],
			branches: [],
			keyedRepeats: [],
			events: [
				{ hostNodeId: 'host:button', eventName: 'click', symbolIds: ['symbol:child'] },
			],
			domUpdates: [
				{
					hostNodeId: 'host:output',
					graphNodeId: 'state:count',
					path: [],
					symbolId: 'symbol:text',
					target: { kind: 'text' },
				},
			],
			asyncBoundaries: [
				{
					id: 'async:0',
					kind: 'async-boundary',
					anchorOrder: 0,
					startAnchor: { strategy: 'dom-order-comment', index: 0 },
					endAnchor: { strategy: 'dom-order-comment', index: 1 },
					asyncReads: [
						{
							source: 'count',
							graphNodeId: 'state:count',
							path: [],
							runnerSymbolId: 'symbol:runner',
						},
					],
					armRecords: [],
				},
			],
		} as never,
		protocolState: { version: 1, cells: [], computed: [] },
	}, 'prerender');

	const action = result.actions[0];
	expect(action?.recordKinds).toEqual(
		expect.arrayContaining(['event', 'dom-update', 'async-boundary']),
	);
	expect(action?.plan).toBeUndefined();
	expect(result.unknownRecordModuleIds).toContain('core/web/resume-storage-free');
	expect(result.unknownRecordModuleIds).toContain('web/payload-full-storage-free');
	expect(result.unknownRecordModuleIds).not.toContain('core/web/resume');
	expect(result.unknownRecordModuleIds).not.toContain('web/payload-full');
});

/**
 * The building half of a keyed repeat is folded into the record that can reach
 * it, because the record is where the fact lives: `rowTemplate` is markup for a
 * key the server never sent, `emptyArm` is markup for "nothing matches", and a
 * record carrying neither can never mint or raise anything. The bundler reads
 * this to decide whether the app writes the mint's specifier at all, so a repeat
 * that only reorders must leave the module id off - otherwise every app with a
 * list ships the chunk.
 */
function repeatDemandMap(
	repeat: Record<string, unknown>,
): ReturnType<typeof createRuntimeDemandMap> {
	return createRuntimeDemandMap(
		{
			symbolResolver: {
				passId: 'symbol-resolver',
				dynamicImportOwner: 'generated-symbol-resolver',
				syncPolicies: [],
				diagnostics: [],
				symbols: [],
			},
			symbolModules: { passId: 'symbol-modules', modules: [], diagnostics: [] },
			publicRenderModule: {
				passId: 'public-render-module',
				moduleSource: '',
				ssrModuleSource: '',
				rootExportName: null,
				ssrExportName: null,
				diagnostics: [],
			},
			protocolView: {
				version: 1,
				locators: [],
				behaviors: [],
				elementHandles: [],
				branches: [],
				events: [],
				domUpdates: [],
				asyncBoundaries: [],
				keyedRepeats: [
					{
						id: 'repeat:0',
						parentHostNodeId: 'host:list',
						collectionGraphNodeId: 'state:rows',
						collectionPath: [],
						keyPath: ['id'],
						itemName: 'row',
						rowEvents: [],
						...repeat,
					},
				],
			},
			protocolState: { version: 1, cells: [], computed: [] },
		} as never,
		'plain-ssr',
	);
}

function repeatRecordModules(
	map: ReturnType<typeof createRuntimeDemandMap>,
): ReadonlyArray<string> {
	return (
		map.payloadRecords.find((record) => record.kind === 'keyed-repeat')?.runtimeModuleIds ?? []
	);
}

test('a repeat that only reorders served rows demands no row mint', () => {
	const modules = repeatRecordModules(repeatDemandMap({}));
	expect(modules).toContain('web/resume-keyed-repeats');
	expect(modules).not.toContain('web/fns/row-mint');
});

test('a repeat carrying a component identity demands the component mint', () => {
	const modules = repeatRecordModules(
		repeatDemandMap({ rowComponent: { componentEdgeId: 'edge:0', componentName: 'App' } }),
	);
	expect(modules).toContain('web/fns/row-component-mint');
	// The markup mint and the component mint are separate halves: a component row
	// carries no markup, so it must not drag the markup builder in.
	expect(modules).not.toContain('web/fns/row-mint');
});

test('a repeat that only reorders served rows demands no component mint', () => {
	expect(repeatRecordModules(repeatDemandMap({}))).not.toContain('web/fns/row-component-mint');
});

test('only a record that owns an arm demands the arm committer, so other pages can leave it unloaded', () => {
	const committer = 'web/resume-commit-arm';
	const plain = repeatDemandMap({});
	expect(plain.unknownRecordModuleIds).toContain(committer);
	expect(plain.payloadRecords.flatMap((record) => record.runtimeModuleIds)).not.toContain(
		committer,
	);
	expect(
		repeatRecordModules(
			repeatDemandMap({ rowComponent: { componentEdgeId: 'edge:0', componentName: 'App' } }),
		),
	).toContain(committer);
});

test('a repeat carrying row markup demands the row mint', () => {
	expect(
		repeatRecordModules(
			repeatDemandMap({ rowTemplate: { html: '<li></li>', textSlots: [] } }),
		),
	).toContain('web/fns/row-mint');
});

test('a repeat carrying an @empty arm demands the row mint', () => {
	expect(repeatRecordModules(repeatDemandMap({ emptyArm: { html: '<li></li>' } }))).toContain(
		'web/fns/row-mint',
	);
});

test('the row mint reaches a row action through its own repeat record', () => {
	const map = repeatDemandMap({
		rowTemplate: { html: '<li></li>', textSlots: [] },
		rowEvents: [{ hostPath: [0], eventName: 'click', symbolIds: [] }],
	});
	const action = map.actions.find((candidate) => candidate.recordKind === 'keyed-repeat-row');
	expect(action?.payloadRecordIds).toContain('keyed-repeat:repeat:0');
	expect(action?.runtimeModuleIds).toContain('web/fns/row-mint');
});

test('a visible event demands the behavior runtime the resume runtime installs at startup', async () => {
	const { compileTsrxModule } = await import('../src/index.ts');
	const result = await compileTsrxModule({
		filename: '/workspace/src/Reveal.tsui',
		symbols: [],
		source: `
		import { state } from '@markless/core';
		export default function Reveal() @{
			let seen = state(0);
			<aside><p onVisible={() => seen++}>{seen}</p><em onClick={() => seen++}>x</em></aside>
		}
	`,
	});
	for (const map of Object.values(result.runtimeDemandMaps)) {
		const records = map.payloadRecords;
		expect(
			records.find((record) => record.eventName === PROTOCOL_VISIBLE_EVENT_NAME)
				?.runtimeModuleIds,
		).toContain('web/resume-behaviors');
		expect(
			records.find((record) => record.eventName === 'click')?.runtimeModuleIds,
		).not.toContain('web/resume-behaviors');
	}
});

async function panelDemandMap(source: string) {
	const { compileTsrxModule } = await import('../src/index.ts');
	const result = await compileTsrxModule({
		filename: '/workspace/src/Panel.tsui',
		symbols: [],
		source,
	});
	const map = result.runtimeDemandMaps.prerender;
	const kindOf = new Map(map.symbols.map((symbol) => [symbol.symbolId, symbol.kind]));
	const action = (hostNodeId: string, eventName: string) =>
		map.actions.find(
			(candidate) => candidate.hostNodeId === hostNodeId && candidate.eventName === eventName,
		)!;
	const kinds = (symbolIds: ReadonlyArray<string> | undefined) =>
		(symbolIds ?? []).map((symbolId) => kindOf.get(symbolId)).sort();
	return { map, action, kinds };
}

const PANEL = `
	import { computed, state } from '@markless/core';
	export default function Panel() @{
		let query = state('');
		let count = state(0);
		let items = state(['a']);
		const empty = computed(() => query === '');
		<section>
			<input value={query} onInput={(event) => (query = (event.target as HTMLInputElement).value)} />
			<button onClick={() => count++}>{count}</button>
			<button onClick={() => (items = [...items, 'b'])}>add</button>
			<ul>
				@for (const item of items; key item) {
					<li><button onClick={() => (count = 0)}>{item}</button></li>
				}
			</ul>
			@if (empty) {
				<p><button onClick={() => (query = 'x')}>fill</button></p>
			}
		</section>
	}
`;

test('only a branch whose arm renders a list\'s parent demands the arm-list wiring', async () => {
	const armList = 'web/resume-arm-lists';
	const branchModules = (map: Awaited<ReturnType<typeof panelDemandMap>>['map']) =>
		map.payloadRecords.find((record) => record.kind === 'branch')?.runtimeModuleIds ?? [];
	const withList = await panelDemandMap(`
		import { state } from '@markless/core';
		export default function Panel() @{
			let open = state(false);
			let items = state(['a']);
			<section>
				<button onClick={() => (open = !open)}>toggle</button>
				@if (open) {
					<ul>
						@for (const item of items; key item) {
							<li>{item}</li>
						}
					</ul>
				}
			</section>
		}
	`);
	expect(branchModules(withList.map)).toContain(armList);
	const plain = await panelDemandMap(PANEL);
	expect(branchModules(plain.map)).toContain('web/resume-branches');
	expect(branchModules(plain.map)).not.toContain(armList);
	expect(plain.map.unknownRecordModuleIds).toContain(armList);
});

test('a control that flips a branch through a computed reaches the flip, its derive and the arm handlers', async () => {
	const { action, kinds } = await panelDemandMap(PANEL);
	const input = action('h1', 'input');
	expect(input.recordKinds).toContain('branch');
	expect(kinds(input.firstUse?.symbolIds)).toEqual([
		'branch-update',
		'dom-update',
		'event-handler',
		'event-handler',
		'sync-computed-derive',
	]);
	expect(input.firstUse?.runtimeModuleIds).toContain('web/resume-branches');
	expect(input.firstUse?.runtimeModuleIds).toContain('web/resume-commit-arm');
});

test('a control whose writes reach no branch leaves the branch symbols out', async () => {
	const { action, kinds } = await panelDemandMap(PANEL);
	const click = action('h2', 'click');
	expect(click.recordKinds).toContain('branch');
	expect(kinds(click.firstUse?.symbolIds)).toEqual(['dom-update', 'event-handler']);
});

test('a control that grows a keyed repeat reaches the row handlers and the row mint', async () => {
	const { map, action, kinds } = await panelDemandMap(PANEL);
	const add = action('h3', 'click');
	expect(kinds(add.firstUse?.symbolIds)).toEqual(['event-handler', 'event-handler']);
	expect(add.firstUse?.runtimeModuleIds).toContain('web/fns/row-mint');
	const row = map.actions.find((candidate) => candidate.recordKind === 'keyed-repeat-row')!;
	expect(kinds(row.firstUse?.symbolIds)).toEqual(['dom-update', 'event-handler']);
	expect(row.firstUse?.runtimeModuleIds).toContain('web/resume-keyed-repeats');
});

test('a write after an await reaches the arm it flips, so the arm preloads with its control', async () => {
	const { map, kinds } = await panelDemandMap(`
		import { computed, state } from '@markless/core';
		export default function Save() @{
			let failure = state('');
			let note = state('');
			const failed = computed(() => failure !== '');
			const noted = computed(() => note !== '');
			<form onSubmit={async (event) => {
				event.preventDefault();
				const response = await fetch('/save', { method: 'POST' });
				failure = response.ok ? '' : 'rejected';
			}}>
				<button type="submit">Save</button>
				@if (failed) {
					<p role="alert">{failure}</p>
				}
				@if (noted) {
					<p>{note}</p>
				}
			</form>
		}
	`);
	const submit = map.actions.find((candidate) => candidate.eventName === 'submit')!;
	const branchSymbols = map.payloadRecords
		.filter((record) => record.kind === 'branch')
		.map((record) => record.symbolIds ?? []);
	expect(branchSymbols).toHaveLength(2);
	const [flipped, untouched] = branchSymbols;
	expect(submit.firstUse?.symbolIds).toEqual(expect.arrayContaining([...flipped!]));
	expect(submit.firstUse?.symbolIds).not.toEqual(expect.arrayContaining([...untouched!]));
	expect(kinds(submit.firstUse?.symbolIds)).toContain('branch-update');
	expect(submit.firstUse?.runtimeModuleIds).toContain('web/resume-branches');
});

test('an arm no control can flip stays out of every first use', async () => {
	const { map } = await panelDemandMap(`
		import { state } from '@markless/core';
		export default function Fixed() @{
			let count = state(0);
			let shown = state(true);
			<div>
				<button onClick={() => count++}>{count}</button>
				@if (shown) {
					<p>always</p>
				}
			</div>
		}
	`);
	const branchSymbols = map.payloadRecords
		.filter((record) => record.kind === 'branch')
		.flatMap((record) => record.symbolIds ?? []);
	expect(branchSymbols.length).toBeGreaterThan(0);
	for (const action of map.actions)
		for (const symbolId of branchSymbols) expect(action.firstUse?.symbolIds).not.toContain(symbolId);
});

test('a control that picks a @switch case reaches the switch flip', async () => {
	const { map, kinds } = await panelDemandMap(`
		import { state } from '@markless/core';
		export default function Modes() @{
			let mode = state('list');
			<div>
				<button onClick={() => (mode = mode === 'list' ? 'grid' : 'list')}>Mode</button>
				@switch (mode) {
					@case 'grid': {
						<p>grid</p>
					}
					@default: {
						<p>list</p>
					}
				}
			</div>
		}
	`);
	const click = map.actions.find((candidate) => candidate.eventName === 'click')!;
	expect(kinds(click.firstUse?.symbolIds)).toContain('branch-update');
	expect(click.firstUse?.runtimeModuleIds).toContain('web/resume-branches');
});

test('an escalating branch the control reaches leaves its first use unbounded', () => {
	const view = {
		version: 1,
		locators: [],
		events: [{ hostNodeId: 'h1', eventName: 'click', symbolIds: ['symbol:0'] }],
		domUpdates: [],
		behaviors: [],
		elementHandles: [],
		keyedRepeats: [],
		asyncBoundaries: [],
		branches: [
			{
				id: 'branch-site:0',
				startAnchor: { strategy: 'dom-order-comment', index: 0 },
				endAnchor: { strategy: 'dom-order-comment', index: 1 },
				symbolId: 'symbol:1',
				testReads: [{ source: 'open', graphNodeId: 'state:open', path: [] }],
				escalates: true,
			},
		],
	};
	const input = (writes: string) =>
		({
			symbolResolver: {
				passId: 'symbol-resolver',
				dynamicImportOwner: 'generated-symbol-resolver',
				syncPolicies: [],
				diagnostics: [],
				symbols: [
					{
						id: 'symbol:0',
						kind: 'event-handler',
						source: '() => (open = true)',
						parameters: [],
						reads: [],
						writes: [
							{
								source: writes,
								graphNodeId: `state:${writes}`,
								path: [],
								operation: 'assign',
							},
						],
					},
					{ id: 'symbol:1', kind: 'branch-update' },
				],
			},
			symbolModules: { passId: 'symbol-modules', modules: [], diagnostics: [] },
			publicRenderModule: {
				passId: 'public-render-module',
				moduleSource: '',
				ssrModuleSource: '',
				rootExportName: null,
				ssrExportName: null,
				diagnostics: [],
			},
			protocolView: view,
			protocolState: { version: 1, cells: [], computed: [] },
		}) as never;
	expect(createRuntimeDemandMap(input('open'), 'prerender').actions[0]?.firstUse).toBe('unknown');
	expect(createRuntimeDemandMap(input('other'), 'prerender').actions[0]?.firstUse).toEqual({
		symbolIds: ['symbol:0'],
		runtimeModuleIds: expect.arrayContaining(['web/resume-branches']),
	});
});

test('a handler write to a page-space cell is named for the page join; a callback slot write is unknown', () => {
	const input = (graphNodeId: string) =>
		({
			symbolResolver: {
				passId: 'symbol-resolver',
				dynamicImportOwner: 'generated-symbol-resolver',
				syncPolicies: [],
				diagnostics: [],
				symbols: [
					{
						id: 'symbol:0',
						kind: 'event-handler',
						source: '() => (cell = 1)',
						parameters: [],
						reads: [],
						writes: [{ source: 'cell', graphNodeId, path: [], operation: 'assign' }],
					},
				],
			},
			symbolModules: { passId: 'symbol-modules', modules: [], diagnostics: [] },
			publicRenderModule: {
				passId: 'public-render-module',
				moduleSource: '',
				ssrModuleSource: '',
				rootExportName: null,
				ssrExportName: null,
				diagnostics: [],
			},
			protocolView: {
				version: 1,
				locators: [],
				events: [{ hostNodeId: 'h1', eventName: 'click', symbolIds: ['symbol:0'] }],
				domUpdates: [],
				behaviors: [],
				elementHandles: [],
				keyedRepeats: [],
				asyncBoundaries: [],
			},
			protocolState: { version: 1, cells: [], computed: [] },
		}) as never;
	const cell = 'shared:widgets/dial.tsui#dialState/state:box';
	const map = createRuntimeDemandMap(input(cell), 'prerender');
	expect(map.actions[0]?.firstUse).toMatchObject({ pageSpaceWrites: [cell] });
	expect(map.firstUsePage?.resume).toEqual({ symbolIds: [], runtimeModuleIds: expect.any(Array) });
	const slot = 'shared:widgets/dial.tsui#dialState/slot:onTurn';
	expect(createRuntimeDemandMap(input(slot), 'prerender').actions[0]?.firstUse).toBe('unknown');
});

// Tools read these ids to tell lean dispatch from full resume; each must still name a web runtime module.
test('lean dispatch marker modules name existing web runtime sources', () => {
	for (const id of Object.values(LEAN_DISPATCH_MARKER_MODULES).flat()) {
		expect(id).toMatch(/^web\//);
		expect(
			existsSync(
				fileURLToPath(
					new URL(`../../web/src/${id.slice('web/'.length)}.ts`, import.meta.url),
				),
			),
		).toBe(true);
	}
});

// A control written inside an async arm is absent from the flat event stream, yet the page can click it.
test('an event inside an async boundary arm is a planner action owned by its boundary record', async () => {
	for (const [filename, source, eventName] of [
		[
			'/workspace/src/Harbor.tsui',
			`import { computed, state } from '@markless/core';
			export default function Harbor() @{
				let logged = state(0);
				const forecast = computed(async () => ({ vessel: 'Petrel' }));
				<main>
					<output>{logged}</output>
					@try {
						<article><h2>{forecast.vessel}</h2><button onClick={() => logged++}>Log</button></article>
					} @pending {
						<p>waiting</p>
					}
				</main>
			}`,
			'click',
		],
		[
			'/workspace/src/Orders.tsui',
			`import { computed, state } from '@markless/core';
			export default function Orders() @{
				let picked = state('');
				const order = computed(async () => ({ id: 'A-7' }));
				<section>
					<span>{picked}</span>
					@try {
						<form><input onInput={(event) => (picked = order.id)} /></form>
					} @pending {
						<em>loading</em>
					} @catch {
						<em>failed</em>
					}
				</section>
			}`,
			'input',
		],
	] as const) {
		const { compileTsrxModule } = await import('../src/index.ts');
		const result = await compileTsrxModule({ filename, symbols: [], source });
		for (const map of Object.values(result.runtimeDemandMaps)) {
			expect(map.actions.some((action) => action.eventName === eventName)).toBe(false);
			const boundary = map.payloadRecords.find((record) => record.kind === 'async-boundary')!;
			const arm = map.armActions?.find((action) => action.eventName === eventName);
			expect(arm?.payloadRecordIds).toEqual([boundary.recordId]);
			expect(arm?.recordKinds).toContain('async-boundary');
			expect(arm?.runtimeModuleIds).toContain('web/resume-runtime');
			expect(arm?.firstUse).not.toBe('unknown');
			const handlers = map.symbols
				.filter((symbol) => symbol.kind === 'event-handler')
				.map((symbol) => symbol.symbolId);
			expect(arm?.firstUse === 'unknown' ? [] : arm?.firstUse?.symbolIds).toEqual(
				expect.arrayContaining(handlers),
			);
		}
	}
});

test('the submit hold is demanded by an async submit handler and the in-place sender by a form sent in place, and by nothing else', async () => {
	const { compileTsrxModule } = await import('../src/index.ts');
	const result = await compileTsrxModule({
		filename: '/workspace/src/Desk.tsui',
		symbols: [],
		source: `import { state } from '@markless/core';
		export default function Desk() @{
			let note = state('');
			let count = state(0);
			<section>
				<form data-save onSubmit={async (event) => { event.preventDefault(); await fetch('/save'); note = 'saved'; }}>
					<button>Save</button>
				</form>
				<form data-count onSubmit={(event) => { event.preventDefault(); count++; }}>
					<button>Count {count}</button>
				</form>
				<button onClick={async () => { await fetch('/ask'); note = 'asked'; }}>Ask {note}</button>
				@try {
					<form method="post" action="/notes"><input name="note" /></form>
				} @catch (error) {
					<p>{error.message}</p>
				}
			</section>
		}`,
	});
	const hold = 'web/submit-hold';
	const sender = 'web/form-send';
	for (const map of Object.values(result.runtimeDemandMaps)) {
		expect(map.unknownRecordModuleIds).toEqual(expect.arrayContaining([hold, sender]));
		const handlers = map.symbols.filter((symbol) => symbol.runtimeModuleIds.includes(hold));
		expect(handlers).toHaveLength(1);
		const submits = [...map.actions, ...(map.armActions ?? [])].filter((action) => action.eventName === 'submit');
		expect(submits.filter((action) => action.runtimeModuleIds.includes(hold))).toHaveLength(2);
		expect(submits.filter((action) => action.runtimeModuleIds.includes(sender))).toHaveLength(1);
		for (const action of map.actions.filter((entry) => entry.eventName === 'click')) {
			expect(action.runtimeModuleIds).not.toContain(hold);
			expect(action.runtimeModuleIds).not.toContain(sender);
		}
	}
	// The check for a repeat travels in the async submit handler's own module, so no other page loads it.
	const once = result.symbolModules.modules.filter((module) => module.source.includes('@markless/web/fns/submit-once'));
	const submits = result.symbolResolver.symbols.filter((symbol) => symbol.kind === 'event-handler' && symbol.submitsOnce);
	expect(submits).toHaveLength(1);
	expect(once.map((module) => module.symbolId)).toEqual(submits.map((symbol) => symbol.id));
});

test('busy marks, the refresh announcement and the async refresh half are demanded only by a control whose writes reach an async value', async () => {
	const { compileTsrxModule } = await import('../src/index.ts');
	const result = await compileTsrxModule({
		filename: '/workspace/src/Tide.tsui',
		symbols: [],
		source: `import { computed, state } from '@markless/core';
		export default function Tide() @{
			let port = state('Oban');
			let likes = state(0);
			const tide = computed(async () => ({ high: port + ' 06:10' }));
			<section>
				<button onClick={() => (port = 'Mallaig')}>Next port</button>
				<button onClick={() => likes++}>Like {likes}</button>
				@try {
					<p>{tide.high}</p>
				} @pending {
					<p>reading</p>
				}
			</section>
		}`,
	});
	const lazy = ['web/fns/busy-elements', 'web/fns/refresh-announcer', 'web/fns/async-refresh'];
	for (const map of Object.values(result.runtimeDemandMaps)) {
		expect(map.payloadRecords.some((record) => record.kind === 'async-boundary')).toBe(true);
		expect(map.unknownRecordModuleIds).toEqual(expect.arrayContaining(lazy));
		for (const entry of [...map.payloadRecords, ...map.symbols])
			for (const id of lazy) expect(entry.runtimeModuleIds).not.toContain(id);
		for (const id of lazy) expect(map.capabilityModuleIds ?? []).not.toContain(id);
		const clicks = map.actions.filter((action) => action.eventName === 'click');
		expect(clicks).toHaveLength(2);
		expect(clicks.filter((action) => lazy.every((id) => action.runtimeModuleIds.includes(id)))).toHaveLength(1);
		expect(clicks.filter((action) => lazy.some((id) => action.runtimeModuleIds.includes(id)))).toHaveLength(1);
	}
});

test.each([
	{
		name: 'an @if on a module constant',
		source: `
			import { state } from '@markless/core';
			const SHOWN = true;
			export default function Shell() @{
				let count = state(0);
				<>@if (SHOWN) { <div><button onClick={() => count++}>{count}</button>@if (count > 2) { <p>many</p> } @else { <p>few</p> }</div> }</>
			}
		`,
	},
	{
		name: 'a @switch on a module constant',
		source: `
			import { state } from '@markless/core';
			const MODE = 'wide';
			export default function Frame() @{
				let label = state('x');
				<main>@switch (MODE) { @case 'wide': { <section><a onClick={() => (label = 'y')}>{label}</a>@if (label === 'y') { <b>set</b> }</section> } @default: { <i>narrow</i> } }</main>
			}
		`,
	},
])('a branch record names only a flip symbol the module ships: $name', async ({ source }) => {
	const { compileTsrxModule } = await import('../src/index.ts');
	const result = await compileTsrxModule({ filename: '/workspace/src/Shell.tsui', symbols: [], source });
	const shipped = new Set(result.symbolModules.modules.map((module) => module.symbolId));
	const branches = result.runtimeDemandMaps.prerender.payloadRecords.filter(
		(record) => record.kind === 'branch',
	);
	expect(branches.length).toBeGreaterThan(0);
	for (const record of branches)
		for (const symbolId of record.symbolIds ?? []) expect(shipped).toContain(symbolId);
});

test.each([
	{
		name: 'attributes on tabs inside an @if on a module constant',
		source: `
			import { state } from '@markless/core';
			const SHOWN = true;
			export default function Tabs() @{
				let tab = state(0);
				<>@if (SHOWN) { <main><button aria-selected={tab === 0 ? 'true' : 'false'} onClick={() => (tab = 0)}>One</button><button aria-selected={tab === 1 ? 'true' : 'false'} onClick={() => (tab = 1)}>Two</button></main> }</>
			}
		`,
		updates: 2,
	},
	{
		name: 'text and a class inside a @switch on a module constant',
		source: `
			import { state } from '@markless/core';
			const MODE = 'wide';
			export default function Panel() @{
				let label = state('x');
				<section>@switch (MODE) { @case 'wide': { <nav><a class={label === 'y' ? 'on' : 'off'} onClick={() => (label = 'y')}>{label}</a></nav> } @default: { <i>narrow</i> } }</section>
			}
		`,
		updates: 2,
	},
	{
		name: 'text and an attribute inside an @if on a prop',
		source: `
			import { state } from '@markless/core';
			export default function Card({ kind }: { readonly kind: string }) @{
				let name = state('a');
				<figure>@if (kind === 'card') { <button data-name={name === 'a' ? 'own' : 'other'} onClick={() => (name = 'b')}>{name}</button> }</figure>
			}
		`,
		updates: 2,
	},
	{
		name: 'text inside an @if on a prop, inside an @if on a state this click leaves alone',
		source: `
			import { state } from '@markless/core';
			export default function Panel({ big }: { readonly big: boolean }) @{
				let open = state(true);
				let count = state(0);
				<div onKeyDown={() => (open = false)}>@if (open) { <section>@if (big) { <button onClick={() => count++}>{count}</button> }</section> }</div>
			}
		`,
		updates: 1,
	},
])(
	'a control inside a branch its write does not flip takes the updates its write reaches into its first use: $name',
	async ({ source, updates }) => {
		const { compileTsrxModule } = await import('../src/index.ts');
		const result = await compileTsrxModule({ filename: '/workspace/src/Page.tsui', symbols: [], source });
		const map = result.runtimeDemandMaps.prerender;
		const domUpdates = map.symbols
			.filter((symbol) => symbol.kind === 'dom-update')
			.map((symbol) => symbol.symbolId);
		expect(domUpdates).toHaveLength(updates);
		const clicks = map.armActions.filter((action) => action.eventName === 'click');
		expect(clicks.length).toBeGreaterThan(0);
		for (const action of clicks) {
			expect(action.firstUse).toBeTypeOf('object');
			const firstUse = action.firstUse as { readonly symbolIds: ReadonlyArray<string> };
			for (const symbolId of domUpdates) expect(firstUse.symbolIds).toContain(symbolId);
		}
	},
);

test('a click names no update of a text that reads only module constants', async () => {
	const { compileTsrxModule } = await import('../src/index.ts');
	const result = await compileTsrxModule({
		filename: '/workspace/src/Order.tsui',
		symbols: [],
		source: `
			import { state } from '@markless/core';
			import { PROMPT } from './links.ts';
			export default function Order({ short }: { readonly short?: boolean }) @{
				let copied = state('no');
				<figure>@if (!short) { <p>{'Your order: ' + PROMPT}</p> }<button data-copied={copied} onClick={() => (copied = 'yes')}>Copy</button></figure>
			}
		`,
	});
	const map = result.runtimeDemandMaps.prerender;
	const click = map.actions.find((action) => action.eventName === 'click')!;
	const { symbolIds } = click.firstUse as { readonly symbolIds: ReadonlyArray<string> };
	const updates = map.symbols.filter((symbol) => symbol.kind === 'dom-update');
	expect(updates).toHaveLength(2);
	expect(updates.filter((symbol) => symbolIds.includes(symbol.symbolId))).toHaveLength(1);
});

test('a click that opens an @if names the values shown in it, also one that reads only module constants', async () => {
	const { compileTsrxModule } = await import('../src/index.ts');
	const result = await compileTsrxModule({
		filename: '/workspace/src/Bill.tsui',
		symbols: [],
		source: `
			import { computed, state } from '@markless/core';
			import { art } from './art.ts';
			export default function Bill() @{
				let open = state(false);
				let price = state(2);
				const total = computed(() => price * 3);
				<main><button onClick={() => (open = !open)}>Open</button>@if (open) { <p title={art.ink}>{total}</p> }</main>
			}
		`,
	});
	const map = result.runtimeDemandMaps.prerender;
	const { symbolIds } = map.actions.find((action) => action.eventName === 'click')!.firstUse as {
		readonly symbolIds: ReadonlyArray<string>;
	};
	const derives = result.protocolState.computed.flatMap((node) => node.deriveSymbolId ?? []);
	expect(derives).toHaveLength(2);
	expect(symbolIds).toEqual(expect.arrayContaining(derives));
});

// A row rooted by a component, or an arm that runs one, renders records its own component declared in this
// module, so this module's view enumerates them; an imported child's records are its own module's map.
test.each([
	{
		name: 'a row that is the component',
		filename: '/workspace/src/Shelf.tsui',
		source: `import { state } from '@markless/core';
		function Book(props) @{
			let open = state(false);
			<li><button onClick={() => (open = !open)}>{props.book.title}</button>@if (open) { <p>blurb</p> }</li>
		}
		export default function Shelf() @{
			let books = state([{ id: 1, title: 'Dune' }]);
			<ul>@for (const book of books; key book.id) { <Book book={book} /> }</ul>
		}`,
		rows: true,
	},
	{
		name: 'a row element wrapping the component',
		filename: '/workspace/src/Roster.tsui',
		source: `import { state } from '@markless/core';
		function Crew({ member }) @{
			let shown = state('');
			<div><input onInput={(event) => (shown = event.currentTarget.value)} />@if (shown === member.name) { <em>match</em> } @else { <i>{shown}</i> }</div>
		}
		export default function Roster() @{
			let members = state([{ key: 'a', name: 'Ada' }]);
			<section>@for (const member of members; key member.key) { <article><Crew member={member} /></article> }</section>
		}`,
		rows: true,
	},
	{
		name: 'an @if whose arm runs a component holding an async value',
		filename: '/workspace/src/Directory.tsui',
		source: `import { computed, state } from '@markless/core';
		function Profile(props) @{
			const user = computed(async () => ({ name: 'u' + props.id }));
			<article>@try { <h3>{user.name}</h3> } @pending { <i>wait</i> } @catch { <b>no</b> }</article>
		}
		export default function Directory() @{
			let picked = state(0);
			<nav><select onChange={(event) => (picked = Number(event.currentTarget.value))}><option value="1">one</option></select>@if (picked > 0) { <aside><Profile id={picked} /><a onClick={() => (picked = 0)}>x</a></aside> }</nav>
		}`,
		rows: false,
	},
])('records a component renders inside rows or arms are listed: $name', async ({ filename, source, rows }) => {
	const { compileTsrxModule } = await import('../src/index.ts');
	const result = await compileTsrxModule({ filename, symbols: [], source });
	if (rows) expect(result.protocolView.keyedRepeats?.some((repeat) => repeat.rowComponent)).toBe(true);
	else expect(result.protocolView.branches?.some((branch) => branch.escalates)).toBe(true);
	for (const map of Object.values(result.runtimeDemandMaps)) {
		expect(map.nestedRecordModuleIds).toEqual(
			expect.arrayContaining(['web/resume-events', 'web/resume-branches', 'web/resume-commit-arm']),
		);
		if (!rows)
			expect(map.nestedRecordModuleIds).toEqual(
				expect.arrayContaining(['web/resume-async-wiring', 'web/fns/async-plane']),
			);
	}
});

test.each([
	['a component beside a nested list with an @empty block', '<Tag of={part.id} /><p>@for (const use of part.uses; key use) { <i>{use}</i> } @empty { <i>unused</i> }</p>', 'parts', true],
	['two components and a handler in its row', '<Tag of={part.id} /><Dot of={part.id} />', 'parts', undefined],
	['a row it cannot build inside an @if', '<Tag of={part.id} /><p>@for (const use of part.uses; key use) { <i>{use}</i> } @empty { <i>unused</i> }</p>', 'parts', true, true],
	['one component in its row', '<Tag of={part.id} />', 'parts', undefined],
	['plain rows', '<b>{part.id}</b>', 'parts', undefined],
	['rows nothing can change', '<Tag of={part.id} /><p>@for (const use of part.uses; key use) { <i>{use}</i> } @empty { <i>unused</i> }</p>', "[{ id: 'x', uses: [] }]", undefined],
])('a list says it cannot build new rows only when it can change and has no way to: %s', async (_, row, list, expected, arm = false) => {
	const { compileTsrxModule } = await import('../src/index.ts');
	const loop = `<ul>@for (const part of ${list}; key part.id) { <li>${row}<button onClick={() => (last = part.id)}>pick</button></li> }</ul>`;
	const result = await compileTsrxModule({
		filename: '/workspace/src/Parts.tsui',
		symbols: [],
		source: `import { state } from '@markless/core';
		function Tag({ of }) @{ <b>{of}</b> }
		function Dot({ of }) @{ <i>{of}</i> }
		export default function Parts() @{
			let parts = state([{ id: 'a', uses: ['one'] }]);
			let last = state('');
			let open = state(true);
			<main><button onClick={() => (parts = [...parts, { id: 'b', uses: [] }])}>add</button><button onClick={() => (open = !open)}>{last}</button>${arm ? `@if (open) { <div>${loop}</div> }` : loop}</main>
		}`,
	});
	for (const map of Object.values(result.runtimeDemandMaps)) expect(map.unbuiltRows).toBe(expected);
});

test('the arm gate is demanded only by a branch whose arm holds a component that owns a value, nested arms included', async () => {
	const { compileTsrxModule } = await import('../src/index.ts');
	const gate = 'web/fns/arm-gate';
	const owning = await compileTsrxModule({
		filename: '/workspace/src/Shelf.tsui',
		symbols: [],
		source: `import { computed, state } from '@markless/core';
		function Spine({ id }: { id: number }) @{ const title = computed(() => 'vol ' + id); <p>{title}</p> }
		export default function Shelf() @{
			let outer = state(true);
			let inner = state(false);
			let id = state(1);
			<div><button onClick={() => (inner = !inner)}>Inner</button><button onClick={() => id++}>Next</button>@if (outer) { <section><b>{id}</b>@if (inner) { <Spine id={id} /> }</section> }</div>
		}`,
	});
	expect(owning.protocolView.branches?.some((branch) => branch.armComponents)).toBe(true);
	for (const map of Object.values(owning.runtimeDemandMaps)) {
		const branches = map.payloadRecords.filter((record) => record.kind === 'branch');
		expect(branches.some((record) => record.runtimeModuleIds.includes(gate))).toBe(true);
		expect(map.capabilityModuleIds).toContain(gate);
		expect(map.unknownRecordModuleIds).toContain(gate);
		expect(map.nestedRecordModuleIds).toContain(gate);
	}
	const plain = await compileTsrxModule({
		filename: '/workspace/src/Lamp.tsui',
		symbols: [],
		source: `import { state } from '@markless/core';
		function Icon({ name }: { name: string }) @{ <i>{name}</i> }
		export default function Lamp() @{
			let on = state(false);
			<div><button onClick={() => (on = !on)}>Switch</button>@if (on) { <Icon name="bulb" /> } @else { <p>dark</p> }</div>
		}`,
	});
	expect(plain.protocolView.branches?.length).toBeGreaterThan(0);
	for (const map of Object.values(plain.runtimeDemandMaps)) {
		for (const entry of [...map.payloadRecords, ...map.actions, ...map.symbols])
			expect(entry.runtimeModuleIds).not.toContain(gate);
		expect(map.capabilityModuleIds ?? []).not.toContain(gate);
		expect(map.nestedRecordModuleIds ?? []).not.toContain(gate);
	}
});

test.each([
	{ handler: "async () => { await fetch('/api/tide', { method: 'POST' }); }", sends: true },
	{ handler: '() => likes++', sends: undefined },
])('a module says whether a handler of its own may send a request: $handler', async ({ handler, sends }) => {
	const { compileTsrxModule } = await import('../src/index.ts');
	const result = await compileTsrxModule({
		filename: '/workspace/src/Save.tsui',
		symbols: [],
		source: `
			import { state } from '@markless/core';
			export default function Save() @{
				let likes = state(0);
				<button onClick={${handler}}>Save {likes}</button>
			}
		`,
	});
	for (const map of Object.values(result.runtimeDemandMaps)) expect(map.sendsRequests).toBe(sends);
});
