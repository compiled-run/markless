// Static edge: full-tier resume always constructs the browser resume runtime;
// the demand map co-demands web/resume with web/payload-resume on every tier
// that loads this module. The chunk groups keep resume core in its own chunk.
import type { RuntimeGraph } from '@markless/runtime';
import { createResumeRuntime, type ResumeRuntime } from './resume.ts';
import {
	type ResumeHandoff,
	type ResumePayloadScriptsInput,
	type ResumePayloadScriptsResult,
} from './payload-full.ts';
import type { decodePayloadScripts } from '../../serializer/src/protocol-client.ts';
import type { DecodedPayloadScripts } from '../../serializer/src/protocol-client-storage.ts';
import { createRuntimeGraphFromResumePayload } from './payload-graph-construct.ts';
import { applyDirectJournalEntries } from './dom-journal-direct.ts';
import { isDirectJournalEntry, loadRangeJournal } from './dom-journal-load.ts';
import {
	CONTAINER_RETIRE_PROPERTY,
	type RetirableContainer,
	deleteResumedPayload,
	getAlreadyResumedPayload,
	getRetiredResumedPayload,
	setResumedPayload,
	wakeNoopResume,
} from './payload-resume-registry.ts';
import { marklessInstanceScopedLoadSymbol } from './fns/instance-scope.ts';

// Every wake site drops the promise `resumeContainerEvent` returns. A container
// torn down mid-boot refuses against DOM that is gone and that refusal names
// nothing, so it resolves as a no-op; a root still in the document keeps its
// rejection, the one channel a live page can see the refusal on. The generated
// handoff marks the root before it calls in; an explicit
// `resumeFromPayloadDocument` carries no mark and always stays loud.
function containWakeBoot(
	root: ResumePayloadScriptsInput['root'],
	boot: Promise<ResumePayloadScriptsResult>,
): Promise<ResumePayloadScriptsResult> {
	if (!(root as { readonly __asyncResumeRuntimeStarted?: boolean }).__asyncResumeRuntimeStarted)
		return boot;
	return boot.catch((error) => {
		if ((root as { readonly isConnected?: boolean }).isConnected !== false) throw error;
		return wakeNoopResume;
	});
}

// Streamed settles (T107) leave records + snapshot patches in the document.
// Only pages that actually streamed pay for the adoption module: the check
// is one selector; the overlay chunk loads on demand.
async function adoptStreamedPatchesIfPresent(
	decoded: ReturnType<typeof decodePayloadScripts>,
	root: ResumePayloadScriptsInput['root'],
	life: unknown,
): Promise<ReturnType<typeof decodePayloadScripts>> {
	const documentHost = (
		root as {
			readonly ownerDocument?: { readonly querySelector?: (selector: string) => unknown };
		}
	).ownerDocument;
	if (
		!documentHost?.querySelector?.(
			'script[type="markless/arm"],script[type="markless/state-patch"]',
		)
	) {
		(root as { __mAdopted?: boolean }).__mAdopted = true;
		return decoded;
	}
	const { adoptStreamedArmPatches } = await import('./resume-stream-patches.ts');
	return adoptStreamedArmPatches(decoded, root, life);
}

export async function resumeFromPayloadScriptsImpl(
	input: ResumePayloadScriptsInput,
	decode: typeof decodePayloadScripts,
	life: unknown,
): Promise<ResumePayloadScriptsResult> {
	if (pageLifetime(input.root) !== life) return wakeNoopResume;
	const resumed = getAlreadyResumedPayload(input.root);
	if (resumed) return resumed;
	const retired = getRetiredResumedPayload(input.root);
	if (retired) return retired;
	const root = input.root as typeof input.root & {
		__mStart?: Promise<ResumePayloadScriptsResult>;
	};
	return containWakeBoot(
		root,
		(root.__mStart ??= startPayloadResume(input, decode, life).finally(() => {
			if (pageLifetime(root) === life) delete root.__mStart;
		})),
	);
}

export async function resumeFromPrerenderRecordsImpl(
	input: Omit<ResumePayloadScriptsInput, 'stateScript' | 'viewScript'> & DecodedPayloadScripts,
): Promise<ResumePayloadScriptsResult> {
	const resumed = getAlreadyResumedPayload(input.root);
	if (resumed) return resumed;
	const retired = getRetiredResumedPayload(input.root);
	if (retired) return retired;
	const root = input.root as typeof input.root & {
		__mStart?: Promise<ResumePayloadScriptsResult>;
	};
	const life = pageLifetime(root);
	return containWakeBoot(
		root,
		(root.__mStart ??= startDecodedResume(input, input, life).finally(() => {
			if (pageLifetime(root) === life) delete root.__mStart;
		})),
	);
}

// The inline resumer keeps dispatch for the page's life and reads its key policies
// off this map, so once the runtime owns the cells it answers from the live graph.
function liveSyncPolicyCells(graph: RuntimeGraph): Map<string, unknown> {
	const cells = new Map<string, unknown>();
	// A prerender trigger group that wakes later redefines `get` on this same map.
	Object.defineProperty(cells, 'get', {
		configurable: true,
		writable: true,
		value: (graphNodeId: string) => graph.read(graphNodeId, []),
	});
	return cells;
}

const pageLifetime = (root: object): unknown => (root as { readonly __mL?: object }).__mL;

async function startPayloadResume(
	input: ResumePayloadScriptsInput,
	decode: typeof decodePayloadScripts,
	life: unknown,
): Promise<ResumePayloadScriptsResult> {
	// Streamed settles left records + snapshot patches in the document; adopt
	// them before graph construction so the settled DOM resumes interactive.
	const decoded = await adoptStreamedPatchesIfPresent(decode(input), input.root, life);
	const result = await startDecodedResume(input, decoded, life);
	if (pageLifetime(input.root) === life) registerLiveDispatch(input, result.runtime);
	return result;
}

type SymbolLoader = ResumePayloadScriptsInput['loadSymbol'];
type LoadedSymbol = ReturnType<SymbolLoader>;

// An evaluated symbol module never changes, and a repeat import() of it still costs a task.
function heldSymbolLoader(load: SymbolLoader): SymbolLoader {
	const held = new Map<string, LoadedSymbol>();
	return (symbolId) => {
		const loaded = held.get(symbolId);
		if (loaded) return loaded;
		const result = load(symbolId);
		if (typeof result === 'function') held.set(symbolId, result);
		else if (typeof (result as PromiseLike<unknown> | undefined)?.then === 'function') {
			const pending = Promise.resolve(result).then(
				(symbol) => {
					held.set(symbolId, symbol);
					return symbol;
				},
				(error: unknown) => {
					held.delete(symbolId);
					throw error;
				},
			);
			held.set(symbolId, pending);
			return pending;
		}
		return result;
	};
}

type DispatchQueueRoot = {
	readonly __marklessRegisterDispatch?: (
		dispatch: (
			handoff: ResumeHandoff,
			fallback: (handoff: ResumeHandoff) => Promise<void> | void,
		) => Promise<void> | void,
	) => void;
};

// Later events queued behind this boot reach the live runtime directly: the route
// handoff re-imports the resume entry per event, and that import is a task hop.
function registerLiveDispatch(input: ResumePayloadScriptsInput, runtime: ResumeRuntime): void {
	const root = input.root;
	const options =
		input.handoffDispatchOptions ??
		((handoff: ResumeHandoff) => ({
			syncPolicyAlreadyApplied: handoff.syncPolicyAlreadyApplied === true,
			propagationStopped: handoff.propagationStopped === true,
			ignoreUnmatched: true,
		}));
	(root as DispatchQueueRoot).__marklessRegisterDispatch?.((handoff, fallback) =>
		getAlreadyResumedPayload(root)?.runtime === runtime
			? runtime.dispatch(handoff.event, options(handoff))
			: fallback(handoff),
	);
}

async function startDecodedResume(
	input: Omit<ResumePayloadScriptsInput, 'stateScript' | 'viewScript'>,
	decoded: DecodedPayloadScripts,
	life: unknown,
): Promise<ResumePayloadScriptsResult> {
	// Composed children's symbols answer on their own instance's graph nodes.
	const loadSymbol = heldSymbolLoader(marklessInstanceScopedLoadSymbol(input.loadSymbol));
	const graph = await createRuntimeGraphFromResumePayload({
		state: decoded.state,
		view: decoded.view,
		root: input.root,
		loadSymbol,
	});
	if (pageLifetime(input.root) === life)
		input.root.__marklessEventOnlyGraph = liveSyncPolicyCells(graph);
	let runtime: ResumeRuntime | undefined;
	const hostOf = (locator: string) => {
		const element = runtime?.getElement(locator);
		// Still filed, so Markless never let it go.
		const filed = element ? undefined : runtime?.hostElements?.get(locator);
		if (filed)
			void import('./fns/lost-host.ts').then((lost) =>
				lost.reportTakenHost(input.root, filed, () => runtime?.hostElements?.get(locator) === filed),
			);
		return element;
	};
	const applyDomJournal =
		input.applyDomJournal ??
		(async (entries) => {
			if (entries.every(isDirectJournalEntry)) {
				applyDirectJournalEntries(entries, hostOf);
				return;
			}
			const { applyDomJournalEntries } = await loadRangeJournal();
			applyDomJournalEntries(entries, {
				resolveTarget(locator) {
					const rangeAnchor = /^(branch|async-boundary):(.+?):(start|end)$/.exec(
						String(locator),
					);
					if (rangeAnchor) {
						const read = () =>
							rangeAnchor[1] === 'branch'
								? runtime?.getBranch(rangeAnchor[2]!)
								: runtime?.getAsyncBoundary(rangeAnchor[2]!);
						const record = read();
						const start = record?.startAnchor as { readonly parentNode?: unknown } | undefined;
						if (record && start?.parentNode === null)
							void import('./fns/lost-host.ts').then((lost) =>
								lost.reportLostBlock(input.root, start, () => read() === record),
							);
						return rangeAnchor[3] === 'end' ? record?.endAnchor : record?.startAnchor;
					}
					return hostOf(String(locator));
				},
			});
		});
	// An in-place navigation swapped the page while this resume loaded: its payload no longer describes the DOM.
	const stale = () => pageLifetime(input.root) !== life;
	const swapped = stale();
	runtime = createResumeRuntime({
		root: input.root,
		graph,
		state: decoded.state,
		view: swapped ? { ...decoded.view, asyncBoundaries: [] } : decoded.view,
		...(swapped ? { liveHostNodes: new Map() } : {}),
		loadSymbol,
		createVisibilityObserver: input.createVisibilityObserver,
		createRemovalObserver: input.createRemovalObserver,
		applyDomJournal,
		renderBranchHtml: input.renderBranchHtml,
		renderAsyncBoundary: input.renderAsyncBoundary,
		renderData: input.renderData,
		loadRepeatModules: input.loadRepeatModules,
	});
	const retiring = runtime;
	if (!swapped) {
		(input.root as typeof input.root & RetirableContainer)[CONTAINER_RETIRE_PROPERTY] = () => {
			deleteResumedPayload(input.root);
			retiring.dispose();
			// A kept container's next page wakes its own runtime.
			delete (input.root as { __asyncResumeRuntimeStarted?: boolean }).__asyncResumeRuntimeStarted;
		};
		try {
			await runtime.start();
		} catch (error) {
			if (!stale()) throw error;
		}
	}
	if (stale()) {
		runtime.dispose();
		return { decoded, graph, runtime };
	}
	// Reuse the existing streamed or staged dispatch authority.
	input.root.__marklessDispatch ??= (handoff) =>
		runtime!.dispatch(handoff.event, {
			syncPolicyAlreadyApplied: handoff.syncPolicyAlreadyApplied === true,
			propagationStopped: handoff.propagationStopped === true,
			ignoreUnmatched: true,
		});
	(
		input.root as typeof input.root & { __asyncResumeRuntimeStarted?: boolean }
	).__asyncResumeRuntimeStarted = true;

	const result = { decoded, graph, runtime };
	setResumedPayload(input.root, result);
	return result;
}
