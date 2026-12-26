import { expect, test } from 'vitest';
import type { ProtocolViewPayload } from '@markless/serializer';
import { createProtocolStatePayload, renderPayloadScripts } from '../../serializer/src/index.ts';
import { resumeFromPayloadDocument } from '../src/index.ts';

// A handler's writes and those of the callback it calls paint together, whatever the page was doing when the press came.

type Graph = {
	write(write: { graphNodeId: string; value: unknown }): unknown;
	flush(): Promise<void>;
	subscribe(subscription: object): unknown;
	subscribeJournal(listener: (entries: ReadonlyArray<{ value?: unknown }>) => void): unknown;
};
type Context = {
	readonly graph: Graph;
	readonly invokeSymbol: (symbolId: string, context: object) => Promise<unknown>;
};

const macrotask = () => new Promise<void>((resolve) => setTimeout(resolve, 0));

function page() {
	const listeners = { addEventListener() {}, removeEventListener() {} };
	const close = {
		nodeType: 1,
		tagName: 'BUTTON',
		childNodes: [],
		isConnected: true,
		parentElement: null as unknown,
		...listeners,
	};
	const root = {
		nodeType: 1,
		tagName: 'SECTION',
		childNodes: [close],
		isConnected: true,
		parentElement: null,
		__marklessDelegatedDispatch: true,
		...listeners,
	};
	close.parentElement = root;
	const view: ProtocolViewPayload = {
		version: 1,
		locators: [
			{ hostNodeId: 'panel', strategy: 'dom-order', index: 0, tagName: 'section' },
			{ hostNodeId: 'close', strategy: 'dom-order', index: 1, tagName: 'button' },
		],
		events: [{ hostNodeId: 'close', eventName: 'click', symbolIds: ['symbol:close'] }],
		domUpdates: [],
		behaviors: [],
		elementHandles: [],
		asyncBoundaries: [],
	};
	const cell = (name: string, value: number | boolean) => ({
		graphNodeId: `state:${name}`,
		name,
		valueKind: 'scalar' as const,
		value,
	});
	const scripts = renderPayloadScripts({
		state: createProtocolStatePayload({
			cells: [cell('loading', 0), cell('open', true), cell('closes', 0)],
		}),
		view,
	});
	const content = (script: string) =>
		script.replace(/^<script type="markless\/(?:state|view)">/, '').replace('</script>', '');
	const entries: Record<string, { readonly textContent: string }> = {
		'script[type="markless/state"]': { textContent: content(scripts.stateScript) },
		'script[type="markless/view"]': { textContent: content(scripts.viewScript) },
	};
	return {
		close,
		root,
		document: { querySelector: (selector: string) => entries[selector] ?? null },
	};
}

test.each(['while the page is still', 'while an earlier update is running'])(
	'a press %s paints the handler and its slow callback at once',
	async (when) => {
		const { close, root, document } = page();
		const callbackCode = Promise.withResolvers<void>();
		const callbackAsked = Promise.withResolvers<void>();
		const slowUpdate = Promise.withResolvers<void>();
		const { graph, runtime } = (await resumeFromPayloadDocument({
			document,
			root: root as never,
			loadSymbol: ((symbolId: string) => {
				if (symbolId === 'symbol:close')
					return (context: Context) => {
						context.graph.write({ graphNodeId: 'state:open', value: false });
						return context.invokeSymbol('symbol:onClose', { ...context });
					};
				callbackAsked.resolve();
				return callbackCode.promise.then(() => (context: Context) => {
					context.graph.write({ graphNodeId: 'state:closes', value: 1 });
				});
			}) as never,
		})) as unknown as {
			graph: Graph;
			runtime: { dispatch(event: object, options: object): Promise<void> };
		};
		const painted: unknown[] = [];
		graph.subscribe({
			id: 'text:loading',
			graphNodeId: 'state:loading',
			run: () => slowUpdate.promise,
		});
		for (const name of ['open', 'closes'])
			graph.subscribe({
				id: `text:${name}`,
				graphNodeId: `state:${name}`,
				run: (value: unknown) => ({ type: 'setText', locator: name, value }),
			});
		graph.subscribeJournal((entries) => void painted.push(entries.map((entry) => entry.value)));

		if (when === 'while an earlier update is running') {
			graph.write({ graphNodeId: 'state:loading', value: 1 });
			void graph.flush();
		}
		const pressed = runtime.dispatch(
			{ type: 'click', target: close },
			{ ignoreUnmatched: true },
		);
		await callbackAsked.promise;
		slowUpdate.resolve();
		await macrotask();
		expect(painted, 'nothing shows before the callback has run').toEqual([]);

		callbackCode.resolve();
		await pressed;
		expect(painted).toEqual([[false, 1]]);
	},
);
