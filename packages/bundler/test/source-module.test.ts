import { expect, test } from 'vitest';
import { ASYNC_PROTOCOL_VERSION, STORAGE_PROTOCOL_VERSION } from '@markless/serializer';
import { COMPILED_RECORDS_MARK } from '../../serializer/src/protocol/constants.ts';
import { marklessWriteScalar } from '../../web/src/fns/write-scalar.ts';
import { marklessUpdateText } from '../../web/src/fns/update-text.ts';
import { marklessWhenLoaded } from '../../web/src/fns/resident-load.ts';
import {
	marklessDecodeScalarCell,
	marklessReadScalarCell,
	marklessScalarSpecializedError,
} from '../../web/src/fns/scalar-specialized.ts';
import {
	emitResumeModule,
	payloadModule,
	emitSourceModule,
	rewriteSymbolModuleExport,
	symbolVirtualModuleId,
	symbolVirtualModuleSourceFile,
} from '../src/source-module.ts';

const baseInput = {
	filename: '/workspace/app/src/App.tsui',
	payloadId: 'virtual:markless:payload',
	resolverId: 'virtual:markless:resolver',
	environment: 'client' as const,
	clientOutput: 'full' as const,
	publicRenderModuleSource: '',
	publicRenderRootExportName: null,
	publicCsrModuleSource: '',
	publicRenderCsrExportName: null,
	publicSsrModuleSource: '',
	publicRenderSsrExportName: null,
	symbols: [{ id: 'symbol:click', chunk: './click.js', exportName: 'onClick' }],
	symbolRoutes: [],
};

test('only a page that can hold a shared() definition loads the shared() half of the graph', () => {
	const install = 'installMarklessSharedPlane();';

	expect(emitResumeModule({ ...baseInput, holdsShared: true })).toContain(install);
	expect(emitResumeModule(baseInput)).not.toContain(install);

	expect(emitSourceModule({ ...baseInput, holdsShared: true })).toContain(install);
	expect(emitSourceModule(baseInput)).not.toContain(install);
	expect(emitSourceModule({ ...baseInput, environment: 'server', holdsShared: true })).not.toContain(install);
});

test('emitSourceModule keeps full resume behind a dynamic handoff', () => {
	const code = emitSourceModule({
		...baseInput,
		needsFullResume: true,
	});

	expect(code).not.toContain(
		"import { resumeEventOnlyFromPayloadDocument } from '@markless/core/web/event-only-resume';",
	);
	expect(code).not.toContain('function resumeContainerEvent');
	expect(code).not.toContain("import('@markless/core/web/resume')");
	const resumeCode = emitResumeModule({
		...baseInput,
		needsFullResume: true,
	});
	expect(resumeCode).toContain('export function resumeContainerEvent(input) {');
	expect(resumeCode).toContain("import('@markless/core/web/resume')");
	expect(code).not.toMatch(/^\s*const\s+marklessFullResumeModule\s*=\s*import\(/m);
	expect(code).not.toContain(
		"import { resumeFromPayloadDocument } from '@markless/core/web/resume';",
	);
});

test('a full-resume wake whose page an in-place navigation swapped while its code loaded leaves the next page alone', async () => {
	const source = emitResumeModule({ ...baseInput, needsFullResume: true, streamsArms: true })
		.replace(/^import .*;$/gm, '')
		.replace(/export /g, '')
		.replace(/\bimport\(/g, 'loadModule(');
	const wake = async (swapDuring?: string) => {
		const root: Record<string, unknown> = { __mL: {}, querySelector: () => null };
		const resumed: unknown[] = [];
		const adopted: unknown[] = [];
		const loadModule = async (id: string) => {
			// The router's swap gives the container a new page lifetime.
			if (id === swapDuring) root.__mL = {};
			if (id === '@markless/web/fns/streamed-arms')
				return {
					marklessStreamedArms: (armsRoot: unknown) => (
						adopted.push(armsRoot), { loadSymbol: () => undefined, started: () => undefined }
					),
				};
			if (id === '@markless/core/web/resume')
				return {
					resumeFromPayloadDocument: async (input: unknown) => (
						resumed.push(input), { runtime: { dispatch: async () => undefined } }
					),
				};
			return {};
		};
		const resume = new Function('loadModule', `${source}\nreturn resumeContainerEvent;`)(
			loadModule,
		) as (input: unknown) => Promise<void>;
		await resume({ root, event: { type: 'click' } });
		return { resumed: resumed.length, adopted: adopted.length };
	};

	expect(await wake()).toEqual({ resumed: 1, adopted: 1 });
	expect(await wake('@markless/core/web/resume')).toEqual({ resumed: 0, adopted: 1 });
	expect(await wake('@markless/web/fns/streamed-arms')).toEqual({ resumed: 0, adopted: 0 });
});

test('a wake whose page was swapped while the code of its records loaded writes none of them into the next page', async () => {
	const source = emitResumeModule({ ...baseInput, needsFullResume: true, linkedRowComponents: true, renderDataId: 'virtual:render', compiledRecordsId: 'virtual:records' })
		.replace(/^import .*;$/gm, '')
		.replace(/export /g, '')
		.replace(/\bimport\(/g, 'loadModule(');
	const written = async (swaps: boolean) => {
		const root: Record<string, unknown> = {
			__mL: {},
			querySelector: () => ({ textContent: COMPILED_RECORDS_MARK }),
		};
		const pages: unknown[] = [];
		const loadModule = async (id: string) => {
			if (swaps && id === 'virtual:records') root.__mL = {};
			return {
				marklessWriteRecords: () => pages.push(root.__mL),
				resumeFromPayloadDocument: async () => ({ runtime: { dispatch: async () => undefined } }),
			};
		};
		const resume = new Function('loadModule', `${source}\nreturn resumeContainerEvent;`)(loadModule) as (
			input: unknown,
		) => Promise<void>;
		await resume({ root, event: { type: 'click' } });
		return pages.length;
	};
	expect(await written(false)).toBe(1);
	expect(await written(true)).toBe(0);
});

// The execution log forwards a click that leaves the page only to record it; booting the runtime then fetches its code for a page about to go.
test.each([
	['a page that needs full resume', { needsFullResume: true }],
	['a row page', { runtimeDemandMap: { recordKinds: [{ kind: 'keyed-repeat', replaced: true }, { kind: 'dom-update', replaced: true }] } }],
	['a mixed scalar and row page', { runtimeDemandMap: { recordKinds: [{ kind: 'event', replaced: true }, { kind: 'keyed-repeat', replaced: true }, { kind: 'dom-update', replaced: true }] } }],
	['a plain full page', {}],
])('%s records a log-only event without loading the runtime', async (_name, mode) => {
	const run = async (executionLog: 'auto' | 'never', input: Record<string, unknown>) => {
		const source = emitResumeModule({ ...baseInput, ...mode, executionLog })
			.replace(/^import .*;$/gm, '')
			.replace(/export /g, '')
			.replace(/\bimport\(/g, 'loadModule(')
			.replace(/\bimport\.meta\b/g, '({ env: {} })');
		const loaded: string[] = [];
		const loadModule = async (id: string) => {
			loaded.push(id);
			const resumeExport = async () => ({ runtime: { dispatch: async () => undefined } });
			return new Proxy({}, { get: (_target, name) => (name === 'then' ? undefined : resumeExport) });
		};
		const resume = new Function(
			'loadModule',
			'globalThis',
			'payloadRuntimeDemandMap',
			`${source}\nreturn resumeContainerEvent;`,
		)(loadModule, {}, {}) as (input: unknown) => Promise<void>;
		await resume({ root: { __mL: {}, querySelector: () => null }, event: { type: 'click' }, ...input });
		return loaded;
	};
	expect(await run('auto', { logOnly: true, eventRecord: null })).toEqual([]);
	expect(await run('auto', { eventRecord: null })).not.toEqual([]);
	expect(emitResumeModule({ ...baseInput, ...mode, executionLog: 'never' })).not.toContain(
		'input.logOnly && !input.root.__asyncResumeRuntimeStarted',
	);
});

test('server source module carries the prerender wake URL beside the regular resume URL', () => {
	const code = emitSourceModule({
		...baseInput,
		environment: 'server',
		resumeModuleUrl: '/build/resume-A1b2.js',
		prerenderWakeModuleUrl: '/build/prerender-wake-C3d4.js',
	});

	expect(code).toContain('resumeModuleUrl: "/build/resume-A1b2.js"');
	expect(code).toContain('prerenderWakeModuleUrl: "/build/prerender-wake-C3d4.js"');
});

test('prerender record entries do not concatenate the CSR renderer source', () => {
	const code = emitSourceModule({
		...baseInput,
		prerenderRecords: true,
		publicCsrModuleSource:
			'const fetchLocalUpdates = () => {}; function initialWeight() { return 2; }',
	});

	expect(code).not.toContain('fetchLocalUpdates');
	expect(code).not.toContain('initialWeight');
});

test('ordinary client entries pair initializer loaders with canonical render data', () => {
	const code = emitSourceModule({
		...baseInput,
		renderDataId: 'virtual:markless:render-data:App',
		canonicalRenderData: true,
		publicSsrModuleSource: 'async function marklessRenderSsr() {}',
		publicRenderSsrExportName: 'marklessRenderSsr',
	});

	expect(code).toContain(
		`import { marklessPrerenderData } from 'virtual:markless:render-data:App';`,
	);
	expect(code).toContain('\trenderData: marklessPrerenderData,');
	expect(code).toContain('\tloadSymbol: loadSymbol,');
	expect(code).not.toContain('\trenderSsr: marklessRenderSsr');

	const devCode = emitSourceModule({
		...baseInput,
		dev: true,
		renderDataId: 'virtual:markless:render-data:App',
		canonicalRenderData: true,
		publicSsrModuleSource: 'async function marklessRenderSsr() {}',
		publicRenderSsrExportName: 'marklessRenderSsr',
	});
	expect(devCode).toContain('\trenderData: marklessPrerenderData,');
	expect(devCode).toContain('\trenderSsr: marklessRenderSsr');
});

test('a client module carrying the SSR body binds the render data it spreads', () => {
	// The compiler's per-component SSR functions spread bare `marklessRenderData`;
	// leaving it out of the import is a ReferenceError at module evaluation.
	const ssrBody =
		'async function marklessRenderSsr(props, marklessRenderContext) { return { ...marklessRenderData }; }';
	const devCode = emitSourceModule({
		...baseInput,
		dev: true,
		renderDataId: 'virtual:markless:render-data:App',
		canonicalRenderData: true,
		publicSsrModuleSource: ssrBody,
		publicRenderSsrExportName: 'marklessRenderSsr',
	});

	expect(devCode).toContain(ssrBody);
	expect(devCode).toContain(
		`import { marklessPrerenderData, marklessRenderData } from 'virtual:markless:render-data:App';`,
	);

	const prodCode = emitSourceModule({
		...baseInput,
		renderDataId: 'virtual:markless:render-data:App',
		canonicalRenderData: true,
		publicSsrModuleSource: ssrBody,
		publicRenderSsrExportName: 'marklessRenderSsr',
	});

	expect(prodCode).not.toContain(ssrBody);
	expect(prodCode).toContain(
		`import { marklessPrerenderData } from 'virtual:markless:render-data:App';`,
	);
	expect(prodCode).not.toContain('marklessRenderData');
});

test('emitSourceModule gives every authored behavior a direct mount-time loader', () => {
	const code = emitSourceModule({
		...baseInput,
		behaviorSymbols: [
			{ id: 'symbol:attach', chunk: './attach.js', exportName: 'installController' },
		],
	});

	expect(code).toContain('function loadBehaviorSymbol(symbolId)');
	expect(code).toContain(`symbolId === "symbol:attach"`);
	expect(code).toContain(`import('./attach.js')`);
	expect(code.match(/function readMarklessSourceSymbol/g)).toHaveLength(1);
	expect(code).toContain('function readMarklessBehaviorSourceSymbol');
});

test('emitResumeModule routes non-lean event-only entries through the full handoff', () => {
	const code = emitSourceModule({
		...baseInput,
		needsFullResume: false,
	});
	const resumeCode = emitResumeModule({
		...baseInput,
		needsFullResume: false,
	});

	expect(code).not.toContain('resumeEventOnlyFromPayloadDocument');
	expect(code).not.toContain('function resumeContainerEvent');
	expect(resumeCode).not.toContain('resumeEventOnlyFromPayloadDocument');
	expect(resumeCode).toContain("import('@markless/core/web/resume')");
	expect(resumeCode).toContain('export function resumeContainerEvent(input) {');
	expect(code).not.toContain('loadFullResume: marklessFullResumeHandoff');
	expect(code).not.toContain("import('@markless/core/web/resume')");
	expect(code).not.toMatch(/^\s*const\s+marklessFullResumeModule\s*=\s*import\(/m);
	expect(code).not.toContain(
		"import { resumeFromPayloadDocument } from '@markless/core/web/resume';",
	);
});

test('emitResumeModule derives prerender records from linked render data on demand', () => {
	const resumeCode = emitResumeModule({
		...baseInput,
		needsFullResume: true,
		prerenderDataId: 'virtual:markless:render-data:App',
	});

	expect(resumeCode).toContain(
		`import { marklessPrerenderData } from 'virtual:markless:render-data:App';`,
	);
	expect(resumeCode).toContain('derivePrerenderResumeRecords(marklessPrerenderData, loadSymbol)');
	expect(resumeCode).toContain('mergePrerenderPayloadRecords(records, handoff.root)');
	expect(resumeCode).toContain('resumeFromPrerenderRecords');
	// One runtime per container, the same shape the staged fallback uses: this
	// handoff runs on every event, so the derive belongs inside the cache.
	expect(resumeCode).toContain('handoff.root.__marklessFullResumeRuntime ??=');
	expect(resumeCode).not.toContain('resumeFromPayloadDocument');
	expect(resumeCode).not.toContain('App.tsui');
	expect(resumeCode).not.toContain('marklessPrerenderPage');
});

test('emitResumeModule keeps trigger staging behind the prerender wake boundary', () => {
	const ungated = emitResumeModule({
		...baseInput,
		needsFullResume: true,
		payloadView: { asyncBoundaries: [{}] },
	});
	const staged = emitResumeModule({
		...baseInput,
		needsFullResume: true,
		recordsOnly: true,
		// Staged modules keep the fallback surface: trigger groups are the
		// first choice, prerenderDataId feeds the unmatched-interaction path.
		prerenderDataId: 'virtual:markless:render-data:app',
		prerenderTriggerGroups: [
			{
				id: 'self-wake',
				hostNodeId: 'self-wake',
				eventName: 'self-wake',
				hostIndex: -1,
				hostTagName: '*',
				moduleId: 'virtual:markless:trigger-group:App:self-wake',
			},
			{
				id: 'host:play:click',
				hostNodeId: 'host:play',
				eventName: 'click',
				hostIndex: 1,
				hostTagName: 'button',
				moduleId: 'virtual:markless:trigger-group:App:0',
			},
			{
				id: 'branch:player:click:0',
				hostNodeId: 'branch:player:0',
				eventName: 'click',
				hostIndex: -1,
				hostTagName: '*',
				branchStartIndex: 0,
				branchEndIndex: 1,
				hostPath: [0],
				moduleId: 'virtual:markless:trigger-group:App:1',
			},
		],
	});

	expect(ungated).not.toContain('prerender-trigger-resume');
	expect(ungated).toContain('__marklessDispatch');
	expect(staged).toContain("import('@markless/web/fns/prerender-trigger-resume')");
	expect(staged).toContain('graphNodeIds: group.graphNodeIds');
	expect(staged).not.toContain('const { renderPrerenderBoundary }');
	expect(staged.match(/renderAsyncBoundary: \(boundaryId, status, graph\)/g)).toHaveLength(1);
	expect(staged).toContain('const marklessPrerenderData = await marklessLoadPrerenderData()');
	expect(staged).toContain("import('virtual:markless:render-data:app')");
	expect(staged).not.toContain(
		"import { marklessPrerenderData } from 'virtual:markless:render-data:app';",
	);
	expect(staged).toContain('__marklessDispatch');
	// The ungrouped fallback caches its runtime and never registers on the
	// dispatch chain; a registered handler would starve the group loader.
	expect(staged).toContain('handoff.root.__marklessFullResumeRuntime ??=');
	expect(staged).not.toContain('__marklessRegisterDispatch?.(');
	expect(staged).toContain('function readMarklessWakeSourceSymbol');
	expect(staged).toContain('marklessPrerenderBranchTriggerMatches');
	expect(staged).toContain('input.event === 0');
	expect(staged).not.toContain('function readMarklessSourceSymbol');
});

test('every resume module serializes dispatch, streamed or not', () => {
	// A page with no async boundary and no prerender group is the plain case the
	// streamed gate used to leave bare, so two fast keystrokes each ran their
	// handler body as an independent task and interleaved (defect 93).
	const plain = emitResumeModule({
		...baseInput,
		needsFullResume: true,
	});
	const lean = emitResumeModule(scalarResumeInput());

	for (const resumeCode of [plain, lean]) {
		expect(resumeCode).toContain('async function marklessResumeContainerEvent');
		expect(resumeCode).not.toContain('export async function resumeContainerEvent');
		expect(resumeCode).toContain('root.__marklessDispatch');
		expect(resumeCode).toContain('done = tail.then(run, run);');
		// The next dispatch waits until this one finishes or its handler first awaits its own work.
		expect(resumeCode).toContain('done.then(release, release);');
		expect(resumeCode).toContain('tail = started;');
		// The same-event dedupe guard rides with the queue; it closed the
		// lost-click defect and must not be separable from it.
		expect(resumeCode).toContain('(event === lastEvent && eventTime === lastEventTime)');
		expect(resumeCode).toContain('seen.has(event) && seen.get(event) === eventTime');
	}
});

test('emitResumeModule keeps capability-free prerender pages on the lean handoff', () => {
	const resumeCode = emitResumeModule({
		...scalarResumeInput(),
		needsFullResume: false,
		prerenderDataId: 'virtual:markless:render-data:Counter',
	});

	expect(resumeCode).not.toContain('marklessPrerenderData');
	expect(resumeCode).not.toContain('derivePrerenderResumeRecords');
	expect(resumeCode).not.toContain('resumeFromPrerenderRecords');
	expect(resumeCode).not.toContain("import('@markless/core/web/resume')");
});

test('emitResumeModule aligns payload-absent prerender pages with no resume handoff', () => {
	const resumeCode = emitResumeModule({
		...baseInput,
		symbols: [],
		needsFullResume: false,
		prerenderDataId: 'virtual:markless:render-data:Static',
	});

	expect(resumeCode).not.toContain('marklessPrerenderData');
	expect(resumeCode).not.toContain('marklessFullResumeHandoff');
	expect(resumeCode).not.toContain('resumeFromPrerenderRecords');
});

test('emitResumeModule selects the decoder entry from the recorded payload version', () => {
	const storageFree = emitResumeModule({
		...baseInput,
		payloadState: { version: ASYNC_PROTOCOL_VERSION },
		needsFullResume: true,
	});
	const storage = emitResumeModule({
		...baseInput,
		payloadState: { version: STORAGE_PROTOCOL_VERSION },
		needsFullResume: true,
	});

	expect(storageFree).toContain("import('@markless/core/web/resume-storage-free')");
	expect(storageFree).not.toContain("import('@markless/core/web/resume')");
	expect(storage).toContain("import('@markless/core/web/resume')");
	expect(storage).not.toContain('resume-storage-free');
});

test('emitResumeModule emits a specialized scalar dispatcher with resolved constants', () => {
	const resumeCode = emitResumeModule(scalarResumeInput());

	expect(resumeCode).toContain("from '@markless/web/fns/scalar-specialized';");
	expect(resumeCode).toContain("from '@markless/web/fns/write-scalar';");
	expect(resumeCode).toContain("from '@markless/web/fns/update-text';");
	expect(resumeCode).toContain(
		'marklessScalarEventMatches(input, marklessFindElementAtDomOrderIndex(input.root, 3), "button", "click", "host:button")',
	);
	expect(resumeCode).toContain('const eventTarget = input.event?.target;');
	expect(resumeCode).toContain('input.event?.type === eventName');
	expect(resumeCode).toContain(
		'if (typeof __MARKLESS_DEV_ENABLED__ === "undefined" || __MARKLESS_DEV_ENABLED__) void import("@markless/web/fns/locator-miss")',
	);
	expect(resumeCode).toContain('marklessFindElementAtDomOrderIndex(input.root, 3)');
	expect(resumeCode).toContain('marklessFindElementAtDomOrderIndex(input.root, 5)');
	expect(resumeCode).not.toContain('?? input.element ?? input.event.target');
	expect(resumeCode).toContain('marklessReadScalarCell(input.root, "state:count")');
	expect(resumeCode).toContain('?? {"graphNodeId":"state:count"');
	expect(resumeCode).toContain('input.root.__marklessEventOnlyGraph || new Map()');
	expect(resumeCode).toContain('values.set("state:count", state.value)');
	expect(resumeCode).toContain(
		'marklessDecodeScalarCell(marklessReadScalarCell(input.root, "state:count")',
	);
	expect(resumeCode).not.toContain('state as payloadState');
	expect(resumeCode).toContain('graphNodeId === "state:count"');
	expect(resumeCode).toContain(
		'marklessUpdateText({ domUpdate: { hostNodeId: "host:label" }, value: "Count: " + (state.value == null ? \'\' : String(state.value)) }, "host:label").value',
	);
	expect(resumeCode).toContain('loadSymbol("symbol:click")');
	expect(resumeCode).not.toContain('input.loadSymbol("symbol:click")');
	expect(resumeCode).not.toContain('@markless/web/event-only-lean/scalar-core');
	expect(resumeCode).not.toContain('@markless/web/event-only-lean/lean-shared');
	expect(resumeCode).not.toContain('@markless/web/event-only-lean/row');
	expect(resumeCode).not.toContain('@markless/web/inline/sync-policy-core');
	expect(resumeCode).not.toContain('payloadRuntimeDemandMap.actions.find');
	expect(resumeCode).not.toContain('payloadView.domUpdates.find');
	expect(resumeCode).not.toContain('resumeEventOnlyFromPayloadDocument');
	expect(resumeCode).not.toContain("import('@markless/core/web/resume')");
	expect(resumeCode).toContain('marklessScalarSpecializedHostMiss');
});

test('specialized scalar dispatch preserves a suffix on first and repeated writes', async () => {
	const input = scalarResumeInput();
	const plan = input.runtimeDemandMap.actions[0]!.plan!;
	(plan.textUpdates[0] as { suffix?: string }).suffix = ' units';
	const source = emitResumeModule({
		...input,
		executionLog: 'never',
		symbols: [
			{
				id: 'symbol:click',
				chunk: 'data:text/javascript,export function onClick({graph}){graph.update({graphNodeId:"state:count",update:value=>Number(value)+1})}',
				exportName: 'onClick',
			},
		],
	})
		.replace(/^import .*;$/gm, '')
		.replace(/export /g, '')
		.replace(/\bimport\(/g, 'loadModule(');
	const host = { tagName: 'BUTTON' };
	const label = { tagName: 'OUTPUT', textContent: 'Count: 0 units' };
	const root = { querySelector: () => null };
	const resume = new Function(
		'marklessWriteScalar',
		'marklessUpdateText',
		'marklessDecodeScalarCell',
		'marklessReadScalarCell',
		'marklessScalarSpecializedError',
		'marklessFindElementAtDomOrderIndex',
		'loadModule',
		'readMarklessSourceSymbolWhenLoaded',
		source + '\nreturn resumeContainerEvent;',
	)(
		marklessWriteScalar,
		marklessUpdateText,
		marklessDecodeScalarCell,
		marklessReadScalarCell,
		marklessScalarSpecializedError,
		(_root: unknown, index: number) => (index === 3 ? host : label),
		async () => ({ onClick: () => undefined }),
		marklessWhenLoaded,
	);
	for (let value = 1; value <= 2; value++) {
		await resume({ root, event: { type: 'click', target: host } });
		expect(label.textContent).toBe(`Count: ${value} units`);
	}
});

test('scalar dispatch and staged wake share one neutral DOM-order helper import', () => {
	const resumeCode = emitResumeModule({
		...scalarResumeInput(),
		prerenderTriggerGroups: [
			{
				id: 'host:button:click',
				hostNodeId: 'host:button',
				eventName: 'click',
				hostIndex: 3,
				hostTagName: 'button',
				moduleId: 'virtual:markless:trigger-group:Counter:0',
			},
		],
	});

	expect(
		resumeCode.match(
			/import \{ marklessFindElementAtDomOrderIndex \} from '@markless\/web\/fns\/dom-order';/g,
		),
	).toHaveLength(1);
	expect(resumeCode).not.toMatch(
		/import \{[^\n]*marklessFindElementAtDomOrderIndex[^\n]*\} from '@markless\/web\/fns\/scalar-specialized';/,
	);
});

test('emitSourceModule carries compiled inline variants only on server artifacts', () => {
	const inlineResumerSources = {
		debug: false,
		executionLog: 'never' as const,
		event: 'event-source',
		syncPolicy: 'sync-source',
		graphSyncPolicyOwner: 'graph-owner-source',
		graphSyncPolicyConsumer: 'graph-consumer-source',
	};
	const renderInput = {
		...baseInput,
		inlineResumerSources,
		publicSsrModuleSource: 'function marklessRenderSsr() {}',
		publicRenderSsrExportName: 'marklessRenderSsr',
	};

	const server = emitSourceModule({ ...renderInput, environment: 'server' });
	const client = emitSourceModule(renderInput);

	expect(server).toContain('inlineResumerSources:');
	expect(server).toContain(JSON.stringify(inlineResumerSources));
	expect(client).not.toContain('inlineResumerSources:');
});

test('only a page placing a component with an @if, @switch or @try loads the code that gives its records an instance', () => {
	const composed = { ...baseInput, symbolRoutes: [{ prefix: 'c0:', importSource: './child.tsui' }] };
	const install = 'installMarklessComposedArmRecords();';

	expect(emitResumeModule({ ...composed, placedBlocks: true })).toContain(install);
	expect(emitResumeModule(composed)).not.toContain(install);

	expect(emitSourceModule({ ...composed, directCsr: true, placedBlocks: true })).toContain(install);
	expect(emitSourceModule({ ...composed, directCsr: true })).not.toContain(install);
});

test('composed pages resolve scalar hosts only through served locators', () => {
	const input = scalarResumeInput();
	(input as { symbolRoutes: unknown }).symbolRoutes = [
		{ prefix: 'c0:', importSource: './child.tsui' },
	];
	const resumeCode = emitResumeModule(input as Parameters<typeof emitResumeModule>[0]);
	// Compiled indices live in the page's own coordinates, not the composed container's.
	expect(resumeCode).toContain(
		'marklessScalarServedOwner(input.root, input.event, marklessScalarOwners)',
	);
	expect(resumeCode).toContain('marklessScalarLocate(input.root, "host:button", -1, "button")');
	expect(resumeCode).not.toContain('marklessFindElementAtDomOrderIndex(input.root, 3)');
	expect(resumeCode).toContain("import('@markless/core/web/resume')");
	expect(resumeCode).toContain('return marklessScalarSpecializedFallback(input, "event-match");');
	// An event the execution log forwards only to record it never wakes the full runtime.
	expect(resumeCode.indexOf('if (input.logOnly) return;')).toBeGreaterThan(-1);
	expect(resumeCode.indexOf('if (input.logOnly) return;')).toBeLessThan(
		resumeCode.indexOf('return marklessScalarSpecializedFallback(input, "event-match");'),
	);
});

test('a page that needs full resume keeps its scalar actions lean behind a full fallback', () => {
	const resumeCode = emitResumeModule({ ...scalarResumeInput(), needsFullResume: true });
	expect(resumeCode).toContain('async function marklessRunScalar0');
	expect(resumeCode).toContain(
		'if (input.root.__asyncResumeRuntimeStarted) return marklessFullResumeHandoff',
	);
	expect(resumeCode).toContain(
		'marklessScalarServedPrime(input.root, input.element, marklessScalarOwners)',
	);
	expect(resumeCode).toContain('marklessScalarLocate(input.root, "host:button", 3, "button")');
	expect(resumeCode).toContain("import('@markless/core/web/resume')");
	expect(emitResumeModule(scalarResumeInput())).not.toContain('marklessScalarServedOwner');
});

test('a conservatively classed module runs plain-ssr scalar plans only through served locators', () => {
	const input = scalarResumeInput();
	const resumeCode = emitResumeModule({
		...input,
		runtimeDemandMap: {
			recordKinds: [{ kind: 'event', replaced: false }],
			actions: input.runtimeDemandMap.actions.map(({ plan: _plan, ...action }) => action),
		},
		servedScalarPlans: input.runtimeDemandMap,
		needsFullResume: true,
	});
	expect(resumeCode).toContain('async function marklessRunScalar0');
	expect(resumeCode).toContain('marklessScalarLocate(input.root, "host:button", -1, "button")');
	expect(resumeCode).not.toContain(
		'marklessScalarEventMatches(input, marklessFindElementAtDomOrderIndex',
	);
	expect(resumeCode).toContain("import('@markless/core/web/resume')");
	expect(
		emitResumeModule({
			...input,
			runtimeDemandMap: { recordKinds: [] },
			needsFullResume: true,
		}),
	).not.toContain('marklessRunScalar0');
});

test('specialized scalar dispatcher excludes composed child symbols without a route', () => {
	const input = scalarResumeInput();
	input.payloadView.events[0] = {
		hostNodeId: 'host:button',
		eventName: 'click',
		symbolIds: ['c0:symbol:click'],
	};
	const resumeCode = emitResumeModule(input);

	expect(resumeCode).not.toContain('marklessDecodeScalarCell');
	expect(resumeCode).not.toContain('async function marklessRunScalar0');
	expect(resumeCode).toContain("import('@markless/core/web/resume')");
});

test('specialized scalar dispatcher raises cell validation before fallback-capable work', () => {
	const resumeCode = emitResumeModule(scalarResumeInput());
	const decodeIndex = resumeCode.indexOf(
		'marklessDecodeScalarCell(marklessReadScalarCell(input.root, "state:count")',
	);
	const tryIndex = resumeCode.indexOf(
		'\ttry {',
		resumeCode.indexOf('async function marklessRunScalar0'),
	);
	const hostMissIndex = resumeCode.indexOf('marklessScalarSpecializedHostMiss(input, "host")');

	expect(decodeIndex).toBeGreaterThan(-1);
	expect(tryIndex).toBeGreaterThan(-1);
	expect(hostMissIndex).toBeGreaterThan(tryIndex);
	expect(decodeIndex).toBeLessThan(tryIndex);
});

test('specialized scalar dispatcher accepts the real raw event entry shape', () => {
	const resumeCode = emitResumeModule(scalarResumeInput());

	expect(resumeCode).toContain('const eventTarget = input.event?.target;');
	expect(resumeCode).toContain('host === eventTarget');
	expect(resumeCode).toContain('host.contains(eventTarget)');
	expect(resumeCode).toContain('input.event?.type === eventName');
	expect(resumeCode).toContain('host.tagName.toLowerCase() !== tagName');
	expect(resumeCode).not.toContain('input.eventRecord?.eventName');
});

test('specialized scalar dispatcher carries sync policy state through full fallback', () => {
	const input = scalarResumeInput();
	// A second, plan-less ACTION keeps the page off scalar-only 'fail' mode so the
	// dispatcher emits the FULL fallback this test is about.
	(input.runtimeDemandMap.actions as Array<Record<string, unknown>>).push({
		hostNodeId: 'host:other',
		eventName: 'input',
		recordKind: 'event',
		recordKinds: ['event'],
		payloadRecordIds: [],
		runtimeModuleIds: [],
	});
	(input.payloadView.events[0] as { syncPolicy?: unknown }).syncPolicy = {
		when: { type: 'graph-truthy', graphNodeId: 'state:count', path: [] },
		actions: ['preventDefault'],
	};
	const resumeCode = emitResumeModule(input);

	expect(resumeCode).toContain(
		'let syncPolicyAlreadyApplied = input.syncPolicyAlreadyApplied === true;',
	);
	expect(resumeCode).toContain('if (syncPolicy && !syncPolicyAlreadyApplied) {');
	expect(resumeCode).toContain('syncPolicyAlreadyApplied = true;');
	expect(resumeCode).toContain('error.syncPolicyAlreadyApplied = syncPolicyAlreadyApplied;');
	expect(resumeCode).toContain(
		'marklessScalarSpecializedFallback(input, error.site ?? "escalate", error.syncPolicyAlreadyApplied === true)',
	);
	expect(resumeCode).toContain(
		'await marklessFullResumeHandoff({ ...input, document: input.root, syncPolicyAlreadyApplied });',
	);
	expect(resumeCode).toContain(
		'await runtime.dispatch(handoff.event, { syncPolicyAlreadyApplied: handoff.syncPolicyAlreadyApplied === true, propagationStopped: handoff.propagationStopped === true, ignoreUnmatched: true });',
	);
	expect(resumeCode).not.toContain('__marklessCsrBootstrapReplayed');
});

test('specialized scalar dispatcher keeps full fallback for non-scalar event actions', () => {
	const input = scalarResumeInput();
	(input.payloadView.events as any[]).push({
		hostNodeId: 'host:date',
		eventName: 'click',
		symbolIds: ['symbol:date'],
	});
	(input.payloadView.locators as any[]).push({
		hostNodeId: 'host:date',
		index: 7,
		tagName: 'button',
	});
	(input.runtimeDemandMap.actions as any[]).push({
		hostNodeId: 'host:date',
		eventName: 'click',
		recordKind: 'event',
		recordKinds: ['event', 'dom-update'],
		payloadRecordIds: [],
		runtimeModuleIds: [],
	});
	const resumeCode = emitResumeModule(input);

	expect(resumeCode).toContain("import('@markless/core/web/resume')");
	expect(resumeCode).toContain(
		'function marklessScalarSpecializedHostMiss(input, site) { return marklessScalarSpecializedFallback(input, site); }',
	);
	expect(resumeCode).toContain('return marklessScalarSpecializedFallback(input, "event-match");');
});

test('emitResumeModule keeps row actions behind the row lean entry', () => {
	const resumeCode = emitResumeModule({
		...baseInput,
		runtimeDemandMap: {
			recordKinds: [
				{ kind: 'keyed-repeat', replaced: true },
				{ kind: 'dom-update', replaced: true },
			],
		},
	});

	expect(resumeCode).toContain(
		"const { resumeScalarRowEventFromPayloadDocument } = await import('@markless/web/event-only-lean/row');",
	);
	expect(resumeCode).not.toContain('@markless/web/event-only-lean/scalar-core');
	expect(resumeCode).not.toContain('resumeEventOnlyFromPayloadDocument');
	// Its full-resume fallback walks after dispatch has reset the event's stop flag.
	expect(resumeCode).toContain('propagationStopped: input.propagationStopped === true,');
});

test('emitResumeModule branches only for mixed scalar and row lean routes', () => {
	const resumeCode = emitResumeModule({
		...baseInput,
		runtimeDemandMap: {
			recordKinds: [
				{ kind: 'event', replaced: true },
				{ kind: 'keyed-repeat', replaced: true },
				{ kind: 'dom-update', replaced: true },
			],
		},
	});

	expect(resumeCode).toContain('if (marklessScalarSpecializedAction(input))');
	expect(resumeCode).toContain('marklessResumeSpecializedScalarEvent(input)');
	expect(resumeCode).not.toContain('@markless/web/event-only-lean/scalar-core');
	expect(resumeCode).toContain('@markless/web/event-only-lean/row');
	expect(resumeCode).not.toContain('resumeEventOnlyFromPayloadDocument');
});

test('emitResumeModule emits the execution log loader only when logging is enabled', () => {
	const enabled = emitResumeModule({ ...scalarResumeInput(), executionLog: 'auto' });
	const disabled = emitResumeModule({ ...scalarResumeInput(), executionLog: 'never' });
	expect(enabled).toContain(
		'globalThis.__mxLoadLog ||= () => import("virtual:markless:dev-log");',
	);
	expect(enabled).toContain('logMarklessSpecializedInteraction(input, marklessLogBefore)');
	expect(enabled).not.toContain('input.eventRecord');
	expect(disabled).not.toContain('virtual:markless:dev-log');
	expect(disabled).not.toContain('logMarklessSpecializedInteraction');
});

test('emitSourceModule wraps direct render summaries only in logging builds', () => {
	const publicRenderModuleSource = 'export function Fixture() { return { root: {} }; }';
	const enabled = emitSourceModule({
		...baseInput,
		executionLog: 'auto',
		publicRenderModuleSource,
		publicRenderRootExportName: 'Fixture',
	});
	const disabled = emitSourceModule({
		...baseInput,
		executionLog: 'never',
		publicRenderModuleSource,
		publicRenderRootExportName: 'Fixture',
	});

	// The direct render body is module-local either way: the emitted module binds
	// `Fixture` once, as the published surface.
	expect(enabled).toContain('logMarklessRenderSummary()');
	expect(enabled).toContain('function marklessCsrFixture()');
	expect(enabled).toContain('function marklessRenderFixture()');
	expect(disabled).toContain('function marklessCsrFixture() { return { root: {} }; }');
	expect(disabled).not.toContain('logMarklessRenderSummary()');
	for (const emitted of [enabled, disabled]) {
		expect(emitted).not.toContain('export function Fixture()');
		expect(emitted).toContain('renderCsr: marklessCsrFixture,');
	}
});

test('emitSourceModule emits the CSR execution log loader only when logging is enabled', () => {
	expect(emitSourceModule({ ...baseInput, executionLog: 'auto' })).toContain(
		'globalThis.__mxLoadLog ||= () => import("virtual:markless:dev-log");',
	);
	expect(emitSourceModule({ ...baseInput, executionLog: 'never' })).not.toContain(
		'virtual:markless:dev-log',
	);
});

// An inactive page must never fetch the instrument: each emitted load waits on the activation flag.
test('emitted execution log loads run only on a page that activated the log', () => {
	const publicRenderModuleSource = 'export function Fixture() { return { root: {} }; }';
	for (const emitted of [
		emitResumeModule({ ...scalarResumeInput(), executionLog: 'auto', installResumeSummary: true }),
		emitSourceModule({
			...baseInput,
			executionLog: 'auto',
			publicRenderModuleSource,
			publicRenderRootExportName: 'Fixture',
		}),
	]) {
		const loads = emitted.match(/[^\n]*globalThis\.__mxLoadLog\(\)[^\n]*/g) ?? [];
		expect(loads.length).toBeGreaterThan(0);
		for (const line of loads) expect(line).toMatch(/if \((?:globalThis\.__mxLog|marklessLogBefore)\)/);
	}
});

function scalarResumeInput() {
	return {
		...baseInput,
		payloadState: {
			cells: [
				{
					graphNodeId: 'state:count',
					name: 'count',
					valueKind: 'scalar',
					value: { version: 1, root: 0, records: [] },
				},
			],
			computed: [],
		},
		payloadView: {
			locators: [
				{ hostNodeId: 'host:button', index: 3, tagName: 'button' },
				{ hostNodeId: 'host:label', index: 5, tagName: 'output' },
			],
			events: [
				{ hostNodeId: 'host:button', eventName: 'click', symbolIds: ['symbol:click'] },
			],
			domUpdates: [
				{
					hostNodeId: 'host:label',
					graphNodeId: 'state:count',
					symbolId: 'symbol:text',
					target: { kind: 'text', prefix: 'Count: ' },
				},
			],
		},
		runtimeDemandMap: {
			recordKinds: [
				{ kind: 'event', replaced: true },
				{ kind: 'dom-update', replaced: true },
			],
			actions: [
				{
					hostNodeId: 'host:button',
					eventName: 'click',
					recordKind: 'event',
					recordKinds: ['event', 'dom-update'],
					payloadRecordIds: [],
					runtimeModuleIds: [],
					plan: {
						version: 1,
						kind: 'scalar',
						symbolId: 'symbol:click',
						cell: 'state:count',
						write: { kind: 'update', updateOperator: '++' },
						textUpdates: [
							{
								hostNodeId: 'host:label',
								graphNodeId: 'state:count',
								symbolId: 'symbol:text',
								prefix: 'Count: ',
							},
						],
					},
				},
			],
		},
	};
}

test('rewriteSymbolModuleExport renames async handler exports too', () => {
	expect(
		rewriteSymbolModuleExport(
			'export async function symbol_0(context) {}',
			'symbol_0',
			'symbol_0_abc',
		),
	).toBe('export async function symbol_0_abc(context) {}');
});

test('rewriteSymbolModuleExport renames an exported constant', () => {
	expect(
		rewriteSymbolModuleExport(
			'function run(context) {}\nexport const symbol_0 = calls([], run);',
			'symbol_0',
			'symbol_0_abc',
		),
	).toBe('function run(context) {}\nexport const symbol_0_abc = calls([], run);');
});

test('symbolVirtualModuleSourceFile reads back the source file symbolVirtualModuleId baked in', () => {
	const filename = '/workspace/app/pages/r/[repo]/index.tsui';
	const id = symbolVirtualModuleId(filename, 'symbol:4');
	expect(symbolVirtualModuleSourceFile(id)).toBe(filename);
	// Rolldown-resolved module ids (chunk.moduleIds) carry a leading \0.
	expect(symbolVirtualModuleSourceFile(`\0${id}`)).toBe(filename);
});

test('symbolVirtualModuleSourceFile rejects non-symbol and malformed virtual ids', () => {
	expect(symbolVirtualModuleSourceFile('/workspace/app/pages/index.tsui')).toBeNull();
	expect(
		symbolVirtualModuleSourceFile('virtual:markless:resume:%2Fapp%2Fpages%2Findex.tsui'),
	).toBeNull();
	expect(symbolVirtualModuleSourceFile('virtual:markless:symbol:no-symbol-id')).toBeNull();
	expect(
		symbolVirtualModuleSourceFile('virtual:markless:symbol:%2Fapp.tsui:symbol:extra'),
	).toBeNull();
});

test('records-only wake uses generic staged resume without payload documents', () => {
	const genericDemand = {
		recordKinds: [
			{ kind: 'event', replaced: false },
			{ kind: 'dom-update', replaced: false },
			{ kind: 'keyed-repeat', replaced: false },
		],
	};
	const wakeCode = emitResumeModule({
		...baseInput,
		needsFullResume: true,
		recordsOnly: true,
		runtimeDemandMap: genericDemand,
		prerenderDataId: 'virtual:markless:render-data:app',
		prerenderTriggerGroups: [
			{
				id: 'host:play:click',
				hostNodeId: 'host:play',
				eventName: 'click',
				hostIndex: 1,
				hostTagName: 'button',
				moduleId: 'virtual:markless:trigger-group:App:0',
			},
		],
	});
	expect(wakeCode).toContain("import('@markless/web/fns/prerender-trigger-resume')");
	expect(wakeCode).toContain(
		'mergePrerenderPayloadRecords({ state: group.state, view: group.view }',
	);
	expect(wakeCode).toContain('resumePrerenderTriggerGroup');
	expect(wakeCode).not.toContain('resumeFromPayloadDocument');
	expect(wakeCode).not.toContain('resumeScalarRowEventFromPayloadDocument');
	expect(wakeCode).not.toContain('@markless/web/event-only-lean/');
});

test('resume module installs the reconcile plane only when the payload carries computeds', () => {
	const withComputed = emitResumeModule({
		...baseInput,
		needsFullResume: true,
		payloadState: {
			cells: [{ graphNodeId: 'state:list' }],
			computed: [{ graphNodeId: 'computed:rows', dependencies: [] }],
		},
	});
	expect(withComputed).toContain(
		"import { installMarklessDerivedReconcile } from '@markless/web/fns/reconcile-plane';",
	);
	// Called at module top level, before any resume entry runs: the plane must be
	// installed before the graph is built, and a bare side-effect import would be
	// dropped because @markless/web declares `sideEffects: false`.
	expect(withComputed).toContain('installMarklessDerivedReconcile();');

	const withoutComputed = emitResumeModule({
		...baseInput,
		needsFullResume: true,
		payloadState: { cells: [{ graphNodeId: 'state:count' }], computed: [] },
	});
	expect(withoutComputed).not.toContain('reconcile-plane');
	expect(withoutComputed).not.toContain('installMarklessDerivedReconcile');

	const noState = emitResumeModule({ ...baseInput, needsFullResume: true });
	expect(noState).not.toContain('reconcile-plane');
});

test('a CSR mount installs the reconcile plane only when the payload carries computeds', () => {
	// A CSR mount has no resume module: it builds its graph from the client
	// source module, so that is where a computed-using CSR app installs.
	const withComputed = emitSourceModule({
		...baseInput,
		directCsr: true,
		hasComputedState: true,
	});
	expect(withComputed).toContain(
		"import { installMarklessDerivedReconcile } from '@markless/web/fns/reconcile-plane';",
	);
	expect(withComputed).toContain('installMarklessDerivedReconcile();');

	expect(
		emitSourceModule({ ...baseInput, directCsr: true, hasComputedState: false }),
	).not.toContain('reconcile-plane');
	// A server-rendered app installs in its resume module instead, so its client
	// source module must not drag the plane into the eager container chunk.
	expect(emitSourceModule({ ...baseInput, hasComputedState: true })).not.toContain(
		'reconcile-plane',
	);
	expect(
		emitSourceModule({ ...baseInput, environment: 'server', hasComputedState: true }),
	).not.toContain('reconcile-plane');
});

// The live-roster half is pay-per-use through the specifier, not through a
// runtime branch: the two modules that call it (the resume start-up wiring and a
// sync computed's re-derive) run on every resumed page, so if either wrote
// `import('@markless/web/fns/roster-resume')` every app would emit its chunk -
// and, because the preload planner is exhaustive over dynamic edges, fetch it.
// Writing the specifier here instead keeps it out of a build in which no
// computed reads an element() roster, however many other computeds it has. Measured on the music-player-ssr fixture: naming it from the
// runtime cost 1,423 gzip on page-load download, almost none of it code.
test('the live-roster loader is named only where a roster derivation can exist', () => {
	const withComputed = emitResumeModule({
		...baseInput,
		needsFullResume: true,
		payloadState: {
			cells: [{ graphNodeId: 'state:list' }],
			computed: [{ graphNodeId: 'computed:rows', dependencies: [] }],
		},
	});
	expect(withComputed).toContain('installMarklessDerivedReconcile();');
	expect(withComputed).not.toContain('roster-resume');

	expect(
		emitResumeModule({
			...baseInput,
			needsFullResume: true,
			payloadState: { cells: [{ graphNodeId: 'state:count' }], computed: [] },
		}),
	).not.toContain('roster-resume');
	expect(emitResumeModule({ ...baseInput, needsFullResume: true })).not.toContain(
		'roster-resume',
	);
	// A page composing a roster family from another module serves that family's
	// computeds, but its own compiled payload holds none.
	expect(
		emitResumeModule({
			...baseInput,
			needsFullResume: true,
			payloadState: { cells: [], computed: [] },
			rosterDerivation: true,
		}),
	).toContain(
		"globalThis.__marklessRosterResume ??= () => import('@markless/web/fns/roster-resume');",
	);

	// A CSR mount evaluates no resume module, so its rows would never be
	// renumbered without the same line on the client source module.
	expect(emitSourceModule({ ...baseInput, directCsr: true, rosterDerivation: true })).toContain(
		"globalThis.__marklessRosterResume ??= () => import('@markless/web/fns/roster-resume');",
	);
	expect(
		emitSourceModule({ ...baseInput, directCsr: true, hasComputedState: true }),
	).not.toContain('roster-resume');
	expect(
		emitSourceModule({ ...baseInput, environment: 'server', rosterDerivation: true }),
	).not.toContain('roster-resume');
});

/**
 * The row mint's specifier is written HERE or nowhere: `resume-keyed-repeats` is
 * loaded by every repeat, so naming the mint there would put its chunk in every
 * app that renders a list. These assertions are the gate - the emit follows the
 * compiler's per-record demand, and a page whose repeats only reorder gets no
 * loader and therefore no chunk.
 */
function repeatDemandMap(runtimeModuleIds: ReadonlyArray<string>) {
	return {
		payloadRecords: [
			{ recordId: 'keyed-repeat:repeat:0', kind: 'keyed-repeat', runtimeModuleIds },
		],
	};
}

test('emitResumeModule writes the row-mint loader only for a repeat that can build', () => {
	expect(
		emitResumeModule({
			...baseInput,
			runtimeDemandMap: repeatDemandMap([
				'web/repeat-runtime',
				'web/resume-keyed-repeats',
				'web/fns/row-mint',
			]),
		}),
	).toContain("globalThis.__marklessRowMint ??= () => import('@markless/web/fns/row-mint');");
});

// One global serves every module on the page, so a later page module's expression-row mint
// must not take it from the component mint a placed child needs; the reverse is fine.
test('a page placing component rows from another module keeps the component mint', async () => {
	const withRenderData = { ...baseInput, renderDataId: 'virtual:markless:render-data:page' };
	const expressionRows = repeatDemandMap([
		'web/repeat-runtime',
		'web/resume-keyed-repeats',
		'web/fns/row-slot-mint',
	]);
	const linked = emitResumeModule({
		...withRenderData,
		runtimeDemandMap: expressionRows,
		linkedRowComponents: true,
	});
	expect(linked).toContain("import('@markless/web/fns/row-component-mint')");
	expect(linked).not.toContain('fns/row-slot-mint');

	const own = emitResumeModule({ ...withRenderData, runtimeDemandMap: expressionRows });
	expect(own).toContain(
		'if (!globalThis.__marklessRowMint?.components) globalThis.__marklessRowMint =',
	);
	const install = new Function(
		'globalThis',
		own.slice(
			own.indexOf('if (!globalThis.__marklessRowMint'),
			own.indexOf('marklessRowSlotMint(...input));') + 31,
		),
	);
	const host: { __marklessRowMint?: { components?: boolean } } = {
		__marklessRowMint: Object.assign(() => undefined, { components: true }),
	};
	const componentMint = host.__marklessRowMint;
	install(host);
	expect(host.__marklessRowMint).toBe(componentMint);
});

test('only rows holding an @if of their own install the row-branch loader', () => {
	const loader = "import('@markless/web/fns/row-branch-mint')";
	const flipping = repeatDemandMap([
		'web/repeat-runtime',
		'web/resume-keyed-repeats',
		'web/fns/row-mint',
		'web/fns/row-branch-mint',
	]);
	const building = repeatDemandMap(['web/repeat-runtime', 'web/resume-keyed-repeats', 'web/fns/row-mint']);
	expect(emitResumeModule({ ...baseInput, runtimeDemandMap: flipping })).toContain(loader);
	expect(emitResumeModule({ ...baseInput, runtimeDemandMap: building })).not.toContain(loader);
	expect(
		emitResumeModule({ ...baseInput, runtimeDemandMap: building, linkedRowBranches: true }),
	).toContain(loader);
});

test('only rows holding text beside other nodes install the row-text loader, beside any row @if', () => {
	const loader = "import('@markless/web/fns/row-text-runs')";
	const building = ['web/repeat-runtime', 'web/resume-keyed-repeats', 'web/fns/row-mint'];
	const runs = repeatDemandMap([...building, 'web/fns/row-text-runs']);
	expect(emitResumeModule({ ...baseInput, runtimeDemandMap: runs })).toContain(loader);
	expect(emitSourceModule({ ...baseInput, environment: 'client', runtimeDemandMap: runs })).toContain(loader);
	expect(emitResumeModule({ ...baseInput, runtimeDemandMap: repeatDemandMap(building) })).not.toContain(loader);
	expect(
		emitResumeModule({ ...baseInput, runtimeDemandMap: repeatDemandMap(building), linkedRowTextRuns: true }),
	).toContain(loader);
	const both = emitResumeModule({
		...baseInput,
		runtimeDemandMap: repeatDemandMap([...building, 'web/fns/row-text-runs', 'web/fns/row-branch-mint']),
	});
	expect(rowPartNames(both)).toEqual(['branches', 'textRuns']);
});

test('only a list that text follows installs the loader that keeps its place', () => {
	const loader = "import('@markless/web/fns/text-beside-rows')";
	const building = ['web/repeat-runtime', 'web/resume-keyed-repeats', 'web/fns/row-mint'];
	const beside = repeatDemandMap([...building, 'web/fns/text-beside-rows']);
	expect(emitResumeModule({ ...baseInput, runtimeDemandMap: beside })).toContain(loader);
	expect(emitSourceModule({ ...baseInput, environment: 'client', runtimeDemandMap: beside })).toContain(loader);
	expect(emitResumeModule({ ...baseInput, runtimeDemandMap: repeatDemandMap(building) })).not.toContain(loader);
	expect(
		emitResumeModule({ ...baseInput, runtimeDemandMap: repeatDemandMap(building), linkedTextBesideRows: true }),
	).toContain(loader);
});

test('only a repeat whose @empty arm shows a live value installs the empty-arm loader, beside any row @if', () => {
	const loader = "import('@markless/web/fns/empty-arm-slots')";
	const building = ['web/repeat-runtime', 'web/resume-keyed-repeats', 'web/fns/row-mint'];
	const live = repeatDemandMap([...building, 'web/fns/empty-arm-slots']);
	expect(emitResumeModule({ ...baseInput, runtimeDemandMap: live })).toContain(loader);
	expect(emitResumeModule({ ...baseInput, runtimeDemandMap: repeatDemandMap(building) })).not.toContain(loader);
	expect(
		emitResumeModule({ ...baseInput, runtimeDemandMap: repeatDemandMap(building), linkedEmptyArmSlots: true }),
	).toContain(loader);
	const both = emitResumeModule({
		...baseInput,
		runtimeDemandMap: repeatDemandMap([...building, 'web/fns/empty-arm-slots', 'web/fns/row-branch-mint']),
	});
	expect(rowPartNames(both)).toEqual(['branches', 'emptyArms']);
});

// Run in one document, each page's install adds its row parts to those an earlier page registered.
function rowPartNames(...modules: string[]): string[] {
	const host: { __marklessRowParts?: Record<string, unknown> } = {};
	for (const module of modules) {
		const lines = module.split('\n').filter((text) => text.startsWith('(globalThis.__marklessRowParts'));
		new Function('globalThis', lines.join('\n'))(host);
	}
	return Object.keys(host.__marklessRowParts ?? {}).sort();
}

test('a page swapped in after another keeps the row parts it needs beside the earlier page\'s', () => {
	const building = ['web/repeat-runtime', 'web/resume-keyed-repeats', 'web/fns/row-mint'];
	const liveEmpty = emitResumeModule({
		...baseInput,
		runtimeDemandMap: repeatDemandMap([...building, 'web/fns/empty-arm-slots']),
	});
	const rowIf = emitSourceModule({
		...baseInput,
		environment: 'client',
		runtimeDemandMap: repeatDemandMap([...building, 'web/fns/row-branch-mint']),
	});
	expect(rowPartNames(liveEmpty)).toEqual(['emptyArms']);
	expect(rowPartNames(liveEmpty, rowIf)).toEqual(['branches', 'emptyArms']);
	expect(rowPartNames(rowIf, liveEmpty)).toEqual(['branches', 'emptyArms']);
});

test('only a repeat nested in another repeat\'s rows installs the nested-repeat loader', () => {
	const loader = "import('@markless/web/fns/nested-repeats')";
	const nested = repeatDemandMap([
		'web/repeat-runtime',
		'web/resume-keyed-repeats',
		'web/fns/nested-repeats',
	]);
	expect(emitResumeModule({ ...baseInput, runtimeDemandMap: nested })).toContain(loader);
	expect(
		emitSourceModule({ ...baseInput, environment: 'client', runtimeDemandMap: nested }),
	).toContain(loader);
	expect(
		emitResumeModule({
			...baseInput,
			runtimeDemandMap: repeatDemandMap(['web/repeat-runtime', 'web/resume-keyed-repeats']),
		}),
	).not.toContain('nested-repeats');
});

test('only a nested repeat over an expression of its enclosing rows installs the row-collection loader', () => {
	const loader = "import('@markless/web/fns/nested-row-collection')";
	const nested = ['web/repeat-runtime', 'web/resume-keyed-repeats', 'web/fns/nested-repeats'];
	const collected = repeatDemandMap([...nested, 'web/fns/nested-row-collection']);
	expect(emitResumeModule({ ...baseInput, runtimeDemandMap: collected })).toContain(loader);
	expect(
		emitSourceModule({ ...baseInput, environment: 'client', runtimeDemandMap: collected }),
	).toContain(loader);
	expect(emitResumeModule({ ...baseInput, runtimeDemandMap: repeatDemandMap(nested) })).not.toContain(
		'nested-row-collection',
	);
	expect(
		emitResumeModule({
			...baseInput,
			runtimeDemandMap: repeatDemandMap(nested),
			linkedNestedRowCollections: true,
		}),
	).toContain(loader);
});

test('emitResumeModule leaves a reorder-only repeat with no row-mint specifier', () => {
	const reorderOnly = emitResumeModule({
		...baseInput,
		runtimeDemandMap: repeatDemandMap(['web/repeat-runtime', 'web/resume-keyed-repeats']),
	});

	expect(reorderOnly).not.toContain('__marklessRowMint');
	expect(reorderOnly).not.toContain('fns/row-mint');
});

test('emitResumeModule leaves a repeat-free page with no row-mint specifier', () => {
	expect(
		emitResumeModule({
			...baseInput,
			runtimeDemandMap: { payloadRecords: [{ recordId: 'overlay:h0', kind: 'overlay' }] },
		}),
	).not.toContain('__marklessRowMint');
});

/**
 * The component-row mint needs this page's render-data surface as well as the
 * bridge. The loader itself names only the bridge - one document can hold two
 * page modules, and a page named in the loader would be whichever module
 * evaluated last - so the surface reaches the runtime on the resume input.
 */
const COMPONENT_ROW_DEMAND = [
	'web/repeat-runtime',
	'web/resume-keyed-repeats',
	'web/fns/row-component-mint',
];

test('the component-row loader names the bridge and nothing page-specific', () => {
	const emitted = emitResumeModule({
		...baseInput,
		renderDataId: '\0markless:render-data:page.tsui',
		runtimeDemandMap: repeatDemandMap(COMPONENT_ROW_DEMAND),
	});

	expect(emitted).toContain("import('@markless/web/fns/row-component-mint')");
	expect(emitted).toContain('mint.marklessRowComponentMint(...input)');
	// One global: the bridge re-exports the template mint, so no second loader.
	expect(emitted).not.toContain("import('@markless/web/fns/row-mint')");
});

// Two pages write the same loader, so the global cannot be the thing that says
// which page a row belongs to.
test('every page writes a byte-identical component-row loader', () => {
	const loaderOf = (renderDataId: string) =>
		emitResumeModule({
			...baseInput,
			renderDataId,
			runtimeDemandMap: repeatDemandMap(COMPONENT_ROW_DEMAND),
		})
			.split('\n')
			.filter((line) => line.includes('RowMint') || line.includes('row-component-mint'))
			.join('\n');

	expect(loaderOf('\0markless:render-data:first.tsui')).toBe(
		loaderOf('\0markless:render-data:second.tsui'),
	);
});

test('the resume handoff carries this page render data to the runtime, lazily', () => {
	const emitted = emitResumeModule({
		...baseInput,
		renderDataId: '\0markless:render-data:page.tsui',
		runtimeDemandMap: repeatDemandMap(COMPONENT_ROW_DEMAND),
	});

	expect(emitted).toContain(
		"renderData: () => import('\0markless:render-data:page.tsui').then((data) => data.marklessPrerenderData),",
	);
});

// Render data is imported statically elsewhere; a lazy import of the same module would not split it.
test('lazy render-data loads name the export-star entry, never the render data itself', () => {
	const renderDataId = '\0markless:render-data:page.tsui';
	const lazyRenderDataId = '\0markless:render-data-entry:page.tsui';
	const rows = emitResumeModule({
		...baseInput,
		renderDataId,
		lazyRenderDataId,
		runtimeDemandMap: repeatDemandMap(COMPONENT_ROW_DEMAND),
	});
	expect(rows).toContain(
		`renderData: () => import('${lazyRenderDataId}').then((data) => data.marklessPrerenderData),`,
	);
	expect(rows).not.toContain(`import('${renderDataId}')`);
});

// A prerendered page already holds its surface at the resume call site, so
// naming it again would be a second edge to the same chunk.
test('a prerendered page hands its already-bound surface over', () => {
	const emitted = emitResumeModule({
		...baseInput,
		prerenderDataId: '\0markless:render-data:page.tsui',
		renderDataId: '\0markless:render-data:page.tsui',
		needsFullResume: true,
		runtimeDemandMap: repeatDemandMap(COMPONENT_ROW_DEMAND),
	});

	expect(emitted).toContain('renderData: () => marklessPrerenderData,');
	expect(emitted).toContain(
		"import { marklessPrerenderData } from '\0markless:render-data:page.tsui';",
	);
});

test('a page with no component row carries no render-data handoff field', () => {
	expect(
		emitResumeModule({
			...baseInput,
			renderDataId: '\0markless:render-data:page.tsui',
			runtimeDemandMap: repeatDemandMap(['web/repeat-runtime', 'web/resume-keyed-repeats']),
		}),
	).not.toContain('renderData:');
});

/**
 * A CSR mount never evaluates a resume module, so the page's own client module
 * is the only place its loader can be installed. Dev hid this: the dev-only
 * resume re-export dragged the resume module in and installed it there.
 */
test('a client module with a component row installs the mint loader itself', () => {
	const code = emitSourceModule({
		...baseInput,
		environment: 'client',
		devResumeReexport: false,
		runtimeDemandMap: repeatDemandMap(COMPONENT_ROW_DEMAND),
	});

	expect(code).toContain("import('@markless/web/fns/row-component-mint')");
	expect(code).toContain('mint.marklessRowComponentMint(...input)');
	// The production shape: no edge to the resume module at all, which is what
	// used to drag the loader in and made this look like it worked in dev.
	expect(code).not.toContain('resumeContainerEvent');
});

test('a client module with no component row installs no mint loader', () => {
	expect(
		emitSourceModule({
			...baseInput,
			environment: 'client',
			runtimeDemandMap: repeatDemandMap(['web/repeat-runtime', 'web/resume-keyed-repeats']),
		}),
	).not.toContain('__marklessRowMint');
});

test('a server module never installs the mint loader', () => {
	expect(
		emitSourceModule({
			...baseInput,
			environment: 'server',
			runtimeDemandMap: repeatDemandMap(COMPONENT_ROW_DEMAND),
		}),
	).not.toContain('__marklessRowMint');
});

// Fail closed: without a canonical render-data module there is no surface to
// render a row against, so naming the bridge would only fetch a dead chunk.
test('emitResumeModule writes no component-row loader without a render-data module', () => {
	expect(
		emitResumeModule({
			...baseInput,
			runtimeDemandMap: repeatDemandMap(COMPONENT_ROW_DEMAND),
		}),
	).not.toContain('row-component-mint');
});

const twoComponentServerInput = {
	...baseInput,
	environment: 'server' as const,
	publicSsrModuleSource: 'function marklessSsrApp(){}\nfunction marklessSsrServed(){}',
	publicRenderSsrExportName: 'marklessSsrApp',
	publicRenderSsrComponentExports: [
		{ exportName: 'App', ssrFunctionName: 'marklessSsrApp' },
		{ exportName: 'Served', ssrFunctionName: 'marklessSsrServed' },
	],
};

// A non-root export is a bare part: no resume module, no preloads. Branding it
// is what lets the render path refuse it as a page instead of serving it inert.
test('a non-root component export is branded as a bare part and the root is not', () => {
	const code = emitSourceModule(twoComponentServerInput);

	expect(code).toContain(
		'export const App = { ...marklessCompiledApp, renderSsr: marklessCompiledApp.renderSsrComponents["App"].renderSsr };',
	);
	expect(code).toContain(
		'export const Served = { ...marklessCompiledApp.renderSsrComponents["Served"], marklessComponentPart: "Served" };',
	);
	// Composition reads the map, so the entries stay unbranded.
	expect(code).toContain(
		'renderSsrComponents: { "App": { renderSsr: marklessSsrApp }, "Served": { renderSsr: marklessSsrServed } },',
	);
});

test('a CSR-only build brands its inert non-root part too', () => {
	const code = emitSourceModule({
		...twoComponentServerInput,
		environment: 'client',
		publicCsrModuleSource: 'function marklessCsrApp(){}',
		publicRenderCsrExportName: 'marklessCsrApp',
	});

	expect(code).toContain(
		'export const Served = { marklessCsrOnlyPart: "Served", marklessComponentPart: "Served" };',
	);
	expect(code).not.toContain('export const App = { marklessCsrOnlyPart');
});

test('emitResumeModule leaves a page with no component row byte-identical', () => {
	const reorderOnly = emitResumeModule({
		...baseInput,
		renderDataId: '\0markless:render-data:page.tsui',
		runtimeDemandMap: repeatDemandMap(['web/repeat-runtime', 'web/resume-keyed-repeats']),
	});

	expect(reorderOnly).toBe(
		emitResumeModule({
			...baseInput,
			runtimeDemandMap: repeatDemandMap(['web/repeat-runtime', 'web/resume-keyed-repeats']),
		}),
	);
	expect(reorderOnly).not.toContain('row-component-mint');
});

test('the payload module ships the demand map without the pack planner first-use sets', () => {
	const action = { hostNodeId: 'h1', eventName: 'click', runtimeModuleIds: [] };
	const withFirstUse = payloadModule({
		state: {},
		view: {},
		runtimeDemandMap: {
			actions: [{ ...action, firstUse: { symbolIds: ['symbol:0'], runtimeModuleIds: [] } }],
			firstUsePage: {
				resume: { symbolIds: [], runtimeModuleIds: [] },
				pageSpaceReaders: [],
				passedProps: [],
				callbackSlots: [],
			},
		},
	});
	expect(withFirstUse).toBe(
		payloadModule({ state: {}, view: {}, runtimeDemandMap: { actions: [action] } }),
	);
	expect(withFirstUse).not.toContain('firstUse');
});

test('served-only scalar dispatch never substitutes the compiled initial value for a missing served cell', () => {
	const input = scalarResumeInput();
	(input as { symbolRoutes: unknown }).symbolRoutes = [
		{ prefix: 'c0:', importSource: './child.tsui' },
	];
	const resumeCode = emitResumeModule(input as Parameters<typeof emitResumeModule>[0]);
	expect(resumeCode).toContain(
		'marklessDecodeScalarCell(marklessReadScalarCell(input.root, "state:count"), ',
	);
	expect(resumeCode).not.toContain('?? {"graphNodeId":"state:count"');
});
