import type { DecodedPayloadScripts } from '../../serializer/src/protocol/client.ts';
import type {
	ProtocolStreamedArmPatch,
	ProtocolStreamedStatePatch,
} from '@markless/serializer';
import { decodeProtocolPayloadLists } from '@markless/serializer/record-templates';

// Show-then-adopt, adopt half (T107 streaming): the __mArm executor already
// swapped settled arm content into the boundary's anchor range pre-runtime;
// the streamed record set and incremental snapshot stayed in the document as
// inert scripts. At wake, this overlay runs BEFORE graph construction and
// record registration, so:
// - the settled snapshot stops the runtime from re-running the computed, and
// - the boundary's armRecords describe the SETTLED arm now in the DOM
//   (arm-relative, D3), never the pending arm the shell payload shipped.
// Patches for ids outside this container's payload are ignored (another
// container owns them). A malformed patch script throws — never half-adopt.
// A template still present in the document is a commit the reveal train has
// QUEUED but not flushed: its boundary still shows @pending, so neither its
// records nor its snapshot may be adopted — the runtime re-demands the
// computed and owns the boundary (the queued commit no-ops at flush). Wakes
// that find no patch scripts set `__mAdopted` themselves, at that check.

type StreamPatchDocumentRoot = {
	readonly ownerDocument?: Document;
	readonly __mL?: object;
	__mAdopted?: boolean;
};

type StreamedStateDelta = ProtocolStreamedStatePatch;

export function adoptStreamedArmPatches(
	decoded: DecodedPayloadScripts,
	root: StreamPatchDocumentRoot,
	// The page lifetime the caller saw before its awaited import; a newer page is not this wake's to adopt.
	life: unknown = root.__mL,
): DecodedPayloadScripts {
	if (root.__mL !== life) return decoded;
	// From here the stream executor leaves every later commit to the runtime.
	root.__mAdopted = true;
	const query = root.ownerDocument?.querySelectorAll?.bind(root.ownerDocument);
	if (!query) return decoded;
	const scripts = [
		...query(
			'script[type="markless/arm"],script[type="markless/state-patch"]',
		),
	];
	if (!scripts.length) return decoded;

	const uncommittedBoundaryIds = new Set(
		[...query('template[m\\:arm]')].map((template) => template.getAttribute('m:arm')),
	);
	const armPatchesByBoundary = new Map<string, ProtocolStreamedArmPatch>();
	const deltas: StreamedStateDelta[] = [];
	// An arm's state patch is the script after its records: two boundaries can show one value.
	let armBoundaryId: string | undefined;
	for (const script of scripts) {
		const boundaryId = script.getAttribute('data-boundary');
		if (boundaryId) {
			armBoundaryId = boundaryId;
			if (!uncommittedBoundaryIds.has(boundaryId))
				armPatchesByBoundary.set(
					boundaryId,
					JSON.parse(script.textContent as string) as ProtocolStreamedArmPatch,
				);
			continue;
		}
		const graphNodeId = script.getAttribute('data-graph-node') ?? '';
		const boundary = decoded.view.asyncBoundaries.find(
			(candidate) => candidate.id === armBoundaryId && candidate.runnerGraphNodeId === graphNodeId,
		);
		if (!boundary || uncommittedBoundaryIds.has(boundary.id)) continue;
		const delta = decodeProtocolPayloadLists(
			'markless/state',
			JSON.parse(script.textContent as string) as StreamedStateDelta | null,
		);
		if (delta) deltas.push(delta);
	}
	const cells = mergeStateRecords(decoded.state.cells, deltas, 'cells');
	const computed = mergeStateRecords(decoded.state.computed, deltas, 'computed');
	const sharedSeeds = mergeStateRecords(
		decoded.state.sharedSeeds ?? [],
		deltas,
		'sharedSeeds',
	);
	const sharedDefinitions = new Map(
		(decoded.state.sharedDefinitions ?? []).map((definition) => [definition.id, definition]),
	);
	for (const delta of deltas)
		for (const definition of delta.sharedDefinitions ?? [])
			if (!sharedDefinitions.has(definition.id)) sharedDefinitions.set(definition.id, definition);

	return {
		state: {
			...decoded.state,
			cells,
			computed,
			...(sharedSeeds.length ? { sharedSeeds } : {}),
			...(sharedDefinitions.size ? { sharedDefinitions: [...sharedDefinitions.values()] } : {}),
		},
		view: {
			...decoded.view,
			asyncBoundaries: decoded.view.asyncBoundaries.map((boundary) => {
				const armPatch = armPatchesByBoundary.get(boundary.id);
				if (!armPatch) return boundary;
				return {
					...boundary,
					initiallyServedArm: armPatch[0],
					armRecords: decodeProtocolPayloadLists(
						'markless/view',
						armPatch[1],
					) as (typeof boundary)['armRecords'],
				};
			}),
		},
	};
}

type NodeRecordKey = 'cells' | 'computed' | 'sharedSeeds';

function mergeStateRecords<
	T extends NonNullable<StreamedStateDelta[NodeRecordKey]>[number],
	K extends NodeRecordKey,
>(
	base: ReadonlyArray<T>,
	deltas: Iterable<StreamedStateDelta>,
	key: K,
): T[] {
	// The page and each component in it list a shared value of their own, and only one of those records carries what was served.
	const records = [...base];
	const places = new Map<string, number[]>();
	const place = (id: string, at: number) =>
		(places.get(id) ?? places.set(id, []).get(id)!).push(at);
	records.forEach((record, at) => place(record.graphNodeId, at));
	for (const delta of deltas)
		for (const addition of (delta[key] ?? []) as ReadonlyArray<T>) {
			const held = places.get(addition.graphNodeId);
			if (held) for (const at of held) records[at] = { ...records[at]!, ...addition };
			else place(addition.graphNodeId, records.push(addition) - 1);
		}
	return records;
}
