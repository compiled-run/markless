// Imported only by a handler the compiler saw call the router's navigate() and read an element handle.
import type { ProtocolArmRecordSet, ProtocolViewPayload } from '@markless/serializer/protocol';
import { getAlreadyResumedPayload } from '../payload-resume-registry.ts';
import { materializeElementHandles } from '../resume-locators.ts';
import type { ResumeDomElement, ResumeElementHandleValue } from '../resume-types.ts';
import { CONTAINER_ATTRIBUTE, RESUME_MODULE_ATTRIBUTE } from './container-region.ts';

type HandlerContext = {
	readonly element?: unknown;
	getElementHandle: (handleIdOrName: string, ownScope?: string) => ResumeElementHandleValue;
};

type ResumeEntry = {
	resumeContainerEvent(input: { readonly root: object; readonly event: 0 }): unknown;
};

type RecordSet = Pick<ProtocolArmRecordSet, 'elementHandles' | 'keyedRepeats' | 'asyncBoundaries'>;

// The page's own records and those of every @try arm it served, nested arms included.
function servedRecordSets(set: RecordSet): RecordSet[] {
	return [
		set,
		...(set.asyncBoundaries ?? []).flatMap((boundary) =>
			boundary.armRecords && !Array.isArray(boundary.armRecords)
				? servedRecordSets(boundary.armRecords as RecordSet)
				: [],
		),
	];
}

/**
 * Settles once `navigation` has and, when it retired the page this handler runs on, once the page
 * shown has started; from then on the handler reads each handle of a shared() that outlives the page
 * (any scope but subtree) on the page shown.
 */
export async function afterNavigate(
	context: HandlerContext,
	navigation: Promise<void> | void,
): Promise<void> {
	const root = (context.element as Element | undefined)?.closest?.(`[${CONTAINER_ATTRIBUTE}]`);
	const page = root as ResumeDomElement | null | undefined;
	const running = page ? getAlreadyResumedPayload(page) : undefined;
	await navigation;
	if (!root || !page || !running || !root.isConnected) return;
	let shown = getAlreadyResumedPayload(page);
	if (shown?.runtime === running.runtime) return;
	if (!shown) {
		const url = root
			.querySelector(`[${RESUME_MODULE_ATTRIBUTE}]`)
			?.getAttribute(RESUME_MODULE_ATTRIBUTE);
		if (!url) return;
		const entry = (await import(
			/* @vite-ignore */ new URL(url, globalThis.location?.href).href
		)) as ResumeEntry;
		(root as { __marklessDelegatedDispatch?: boolean }).__marklessDelegatedDispatch = true;
		await entry.resumeContainerEvent({ root, event: 0 });
		shown = getAlreadyResumedPayload(page);
		if (!shown) return;
	}
	const { runtime } = shown;
	const outliving = new Set(
		(shown.decoded.state.sharedDefinitions ?? []).flatMap((definition) =>
			definition.scope === 'subtree' ? [] : definition.graphNodeIds,
		),
	);
	const sets = servedRecordSets(shown.decoded.view as ProtocolViewPayload as RecordSet);
	const handles = materializeElementHandles(
		page,
		{ get: (hostNodeId: string) => runtime.getElement(hostNodeId) } as Map<
			string,
			ResumeDomElement
		>,
		sets.flatMap((set) => set.elementHandles ?? []),
		sets.flatMap((set) => set.keyedRepeats ?? []),
	);
	const own = context.getElementHandle;
	context.getElementHandle = (id, ownScope) =>
		outliving.has(id) ? handles.get(id, ownScope) : own(id, ownScope);
}
