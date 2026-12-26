import { afterEach, expect, test, vi } from 'vitest';
import { createProtocolStatePayload } from '@markless/serializer';
import { createResumeRuntime, createRuntimeGraphFromResumePayload } from '@markless/web';
import { executionLogVirtualModuleSource } from '../src/execution-log.ts';

type LogGlobal = typeof globalThis & {
	__mxLog?: Set<string>;
	__mxLogInteraction?: (event: unknown) => void;
	__marklessExecutionLedger?: unknown;
};

type FakeElement = {
	readonly nodeType: 1;
	readonly tagName: string;
	readonly childNodes: FakeElement[];
	parentElement?: FakeElement | null;
	addEventListener(): void;
	removeEventListener(): void;
	dispatchEvent(): boolean;
};

afterEach(() => {
	vi.unstubAllGlobals();
	vi.restoreAllMocks();
	delete (globalThis as LogGlobal).__mxLog;
	delete (globalThis as LogGlobal).__mxLogInteraction;
	delete (globalThis as LogGlobal).__marklessExecutionLedger;
});

function element(tagName: string, childNodes: FakeElement[] = []): FakeElement {
	const node: FakeElement = {
		nodeType: 1,
		tagName,
		childNodes,
		addEventListener() {},
		removeEventListener() {},
		dispatchEvent: () => true,
	};
	for (const child of childNodes) child.parentElement = node;
	return node;
}

function domEvent(type: string, target: FakeElement) {
	return {
		type,
		target,
		bubbles: true,
		defaultPrevented: false,
		preventDefault() {},
		stopPropagation() {},
	};
}

let logModuleImport = 0;

async function pageWithLoggedHandler(eventName: string, throws = false) {
	const attributes = new Map<string, string>();
	vi.stubGlobal('document', {
		documentElement: {
			getAttribute: (name: string) => attributes.get(name) ?? null,
			setAttribute: (name: string, value: string) => attributes.set(name, value),
			removeAttribute: (name: string) => attributes.delete(name),
		},
		querySelector: () => null,
		querySelectorAll: () => [],
	});
	const log = ((globalThis as LogGlobal).__mxLog = new Set<string>());
	const printed: string[] = [];
	for (const method of ['info', 'log', 'groupCollapsed'] as const)
		vi.spyOn(console, method).mockImplementation((line: unknown) => printed.push(String(line)));
	vi.spyOn(console, 'groupEnd').mockImplementation(() => {});
	const source = executionLogVirtualModuleSource();
	const logModule = (await import(
		`data:text/javascript;base64,${Buffer.from(source).toString('base64')}#${logModuleImport++}`
	)) as { installMarklessExecutionLog(input?: unknown): Promise<void> };
	await logModule.installMarklessExecutionLog({
		printResumeSummary: false,
		moduleSizes: {
			'symbol:highlight': { raw: 2048, chunk: 'chunk-highlight.js' },
			'web:resume-events': { raw: 1024, chunk: 'chunk-web.js' },
		},
	});

	const option = element('LI');
	const outside = element('P');
	const root = element('MAIN', [element('UL', [option]), outside]);
	const resume = createResumeRuntime({
		root,
		graph: await createRuntimeGraphFromResumePayload({
			state: createProtocolStatePayload({ cells: [] }),
			root,
		} as never),
		view: {
			locators: [
				{ hostNodeId: 'h0', strategy: 'dom-order', index: 0, tagName: 'main' },
				{ hostNodeId: 'h1', strategy: 'dom-order', index: 1, tagName: 'ul' },
				{ hostNodeId: 'h2', strategy: 'dom-order', index: 2, tagName: 'li' },
			],
			events: [{ hostNodeId: 'h2', eventName, symbolIds: ['symbol:highlight'] }],
			domUpdates: [],
			behaviors: [],
			elementHandles: [],
			asyncBoundaries: [],
		} as never,
		loadSymbol: () => () => {
			log.add('symbol:highlight');
			if (throws) throw new Error('handler failed');
		},
		reportRuntimeError: () => {},
	} as never);
	await resume.start();
	const dispatch = (target: FakeElement) =>
		resume.dispatch(domEvent(eventName, target) as never, { ignoreUnmatched: true });
	return { printed, dispatch, option, outside, root };
}

test('a pointermove on markup no record owns prints nothing', async () => {
	const page = await pageWithLoggedHandler('pointermove');

	await page.dispatch(page.outside);
	await page.dispatch(page.root);

	expect(page.printed).toEqual([]);
});

test('a matched pointermove prints when its handler costs bytes, then stays quiet at +0.0 KB', async () => {
	const page = await pageWithLoggedHandler('pointermove');

	await page.dispatch(page.option);
	await page.dispatch(page.option);
	await page.dispatch(page.outside);
	await page.dispatch(page.option);

	expect(page.printed.filter((line) => line.startsWith('markless:'))).toEqual([
		'markless: pointermove on li ran 2 modules, +3.0 KB',
	]);
});

test('a click no record matched prints nothing', async () => {
	const page = await pageWithLoggedHandler('click');

	await page.dispatch(page.outside);

	expect(page.printed).toEqual([]);
});

test('a click prints when it loads code and is silent once warm', async () => {
	const page = await pageWithLoggedHandler('click');

	await page.dispatch(page.option);
	await page.dispatch(page.option);

	expect(page.printed.filter((line) => line.startsWith('markless:'))).toEqual([
		'markless: click on li ran 2 modules, +3.0 KB',
	]);
});

test('a warm click whose handler throws still prints, saying so', async () => {
	const page = await pageWithLoggedHandler('click', true);

	await page.dispatch(page.option).catch(() => {});
	await page.dispatch(page.option).catch(() => {});

	expect(page.printed.filter((line) => line.startsWith('markless:'))).toEqual([
		'markless: click on li ran 2 modules, +3.0 KB · the handler threw',
		'markless: click on li · the handler threw',
	]);
});
