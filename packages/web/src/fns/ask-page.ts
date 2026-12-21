import type { AsyncComputedPlane } from '@markless/runtime';
import type { SerializedGraphPayload } from '../../../serializer/src/value-decode-client.ts';
import { PAGE_VALUES_HEADER, type PageValues } from './page-values-protocol.ts';

type AskContext = {
	readonly graph?: { readonly asyncPlane?: () => AsyncComputedPlane | undefined };
	readonly signal: AbortSignal;
};
type Snapshot = PageValues['values'][number]['snapshot'];
type Asking = { readonly graphNodeIds: Set<string>; readonly answers: Promise<ReadonlyMap<string, Snapshot>> };

// Asks started before the next task share one request: a refresh starts every value it re-asks in one turn.
let asking: Asking | undefined;

/** Runs an async value the browser never runs: the page's own address is asked for its current answer. */
export function marklessAskPage(context: AskContext, graphNodeId: string): Promise<unknown> {
	const id = runningNodeId(context) ?? graphNodeId;
	if (!asking) {
		const graphNodeIds = new Set<string>();
		asking = {
			graphNodeIds,
			answers: new Promise<void>((resolve) => setTimeout(resolve, 0)).then(() => {
				asking = undefined;
				return askPage(graphNodeIds);
			}),
		};
	}
	asking.graphNodeIds.add(id);
	const { answers } = asking;
	const { signal } = context;
	return new Promise((resolve, reject) => {
		const abort = () => reject(signal.reason);
		signal.addEventListener('abort', abort, { once: true });
		answers
			.then((byId) => answerOf(byId, id))
			.finally(() => signal.removeEventListener('abort', abort))
			.then(resolve, reject);
	});
}

// The node whose run holds this signal: one runner serves every instance of its component.
function runningNodeId(context: AskContext): string | undefined {
	for (const [id, node] of context.graph?.asyncPlane?.()?.nodes ?? [])
		if (node.controller?.signal === context.signal) return id;
}

async function askPage(graphNodeIds: ReadonlySet<string>): Promise<ReadonlyMap<string, Snapshot>> {
	const response = await fetch(location.pathname + location.search, {
		headers: { [PAGE_VALUES_HEADER]: [...graphNodeIds].map(encodeURIComponent).join(',') },
		cache: 'no-store',
	});
	// A shared cache in front of the page may answer with its stored document instead.
	if (!response.ok || !response.headers.get('content-type')?.includes('application/json'))
		throw new Error(
			`Markless: ${location.pathname} answered ${response.status} ${response.headers.get('content-type') ?? ''} when asked for its loaded values`,
		);
	const { values } = (await response.json()) as PageValues;
	return new Map(values.map((answer) => [answer.graphNodeId, answer.snapshot]));
}

async function answerOf(byId: ReadonlyMap<string, Snapshot>, graphNodeId: string): Promise<unknown> {
	const snapshot = byId.get(graphNodeId);
	if (!snapshot) throw new Error(`Markless: ${location.pathname} no longer shows the loaded value ${graphNodeId}`);
	const { deserializeGraphValueForClient } = await import('../../../serializer/src/value-decode-client-lazy.ts');
	if (snapshot.status === 'rejected') throw await deserializeGraphValueForClient(snapshot.error as SerializedGraphPayload);
	return deserializeGraphValueForClient(snapshot.value as SerializedGraphPayload);
}
