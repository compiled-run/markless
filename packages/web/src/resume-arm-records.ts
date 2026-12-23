import type { RuntimeGraph } from '@markless/runtime';
import {
	mismatchedElementLocatorError,
	missingElementLocatorError,
	reportLostPlace,
	runtimeResumeError,
} from './inline/resume-errors.ts';
import { marklessElementAt, pageCommentCensus } from './resume-anchor-census.ts';
import type {
	ResumeArmBranchRecord,
	ResumeArmRecordSet,
	ResumeAsyncBoundaryPayload,
	ResumeBranchRecord,
	ResumeDomComment,
	ResumeDomElement,
	ResumeDomNode,
} from './resume-types.ts';

// Arm-branch anchors index in their owning boundary's census, never the page's.
function isArmBranchAnchorComment(comment: ResumeDomComment): boolean {
	const text = comment.data ?? (comment as { readonly textContent?: string }).textContent ?? '';
	return /^\/?markless:(?:arm-)?branch:/.test(text);
}

export {
	composedArmRecordQualifier,
	installComposedArmRecordQualifier,
	type ComposedArmRecordQualifier,
} from './resume-handle-qualifier.ts';

export function boundaryArmRecordSet(value: unknown): ResumeArmRecordSet | null {
	if (!value || Array.isArray(value)) return null;
	const set = value as ResumeArmRecordSet;
	return Array.isArray(set.locators) ? set : null;
}

// CSR mount registers the served arm's event records before the deferred
// runtime starts: the delegated capture listener is already live and fails
// closed, so a synchronous first click inside the served arm must find a record.
export function registerServedArmEventRecords(
	root: ResumeDomElement,
	boundaries: ReadonlyArray<ResumeAsyncBoundaryPayload>,
	register: (element: object, record: ResumeArmRecordSet['events'][number]) => void,
	// An escalating branch open at first render serves its arm the same way, so
	// its records need the same pre-runtime pass or its first click is dropped.
	branches: ReadonlyArray<{
		readonly id?: string;
		readonly startAnchor: ResumeAsyncBoundaryPayload['startAnchor'];
		readonly endAnchor: ResumeAsyncBoundaryPayload['endAnchor'];
		readonly servedArmRecords?: unknown;
		readonly armRecords?: ReadonlyArray<ServedBranchArm>;
	}> = [],
	// The arm a plain branch painted, read off the values the mount seeded.
	paintedArm?: (branch: (typeof branches)[number]) => number | undefined,
): PaintedArmClaim | undefined {
	let comments: ReadonlyArray<ResumeDomComment> | undefined;
	const ranges: Array<{
		readonly startAnchor: ResumeAsyncBoundaryPayload['startAnchor'];
		readonly endAnchor: ResumeAsyncBoundaryPayload['endAnchor'];
		readonly armRecords: ResumeArmRecordSet;
	}> = [];
	for (const boundary of boundaries) {
		const armRecords = boundaryArmRecordSet(boundary.armRecords);
		if (armRecords?.events.length)
			ranges.push({
				startAnchor: boundary.startAnchor,
				endAnchor: boundary.endAnchor,
				armRecords,
			});
	}
	for (const branch of branches) {
		const armRecords = boundaryArmRecordSet(branch.servedArmRecords);
		if (armRecords?.events.length)
			ranges.push({
				startAnchor: branch.startAnchor,
				endAnchor: branch.endAnchor,
				armRecords,
			});
	}
	const painted = new Map<string, NonNullable<ServedBranchArm['events']>>();
	for (const branch of branches) {
		const arm = branch.servedArmRecords ? undefined : paintedArm?.(branch);
		const events = arm === undefined ? undefined : branch.armRecords?.[arm]?.events;
		if (events?.length && branch.id) painted.set(BRANCH_ANCHOR_PREFIX + branch.id, events);
	}
	for (const range of ranges) {
		comments ??= pageCommentCensus(root);
		const startAnchor = comments[range.startAnchor.index];
		if (!startAnchor) continue;
		const arm = materializeArmRecords({
			root,
			startAnchor,
			endAnchor: comments[range.endAnchor.index],
			armRecords: range.armRecords,
		});
		for (const record of arm.events) {
			const element = arm.elementsByHostId.get(record.hostNodeId);
			if (element) register(element, record);
		}
	}
	return painted.size
		? {
				eventNames: [
					...new Set([...painted.values()].flat().map((record) => record.eventName)),
				],
				claim: (target) => claimPaintedArmHosts(target, painted, register),
			}
		: undefined;
}

export type PaintedArmClaim = {
	readonly eventNames: ReadonlyArray<string>;
	readonly claim: (target: unknown) => void;
};

const BRANCH_ANCHOR_PREFIX = 'markless:branch:';

type SiblingNode = ResumeDomNode & {
	readonly data?: string;
	readonly previousSibling?: SiblingNode | null;
	readonly nextSibling?: SiblingNode | null;
	readonly parentNode?: SiblingNode | null;
};

// Finds a painted arm's hosts from the event target up: each level's siblings, never the page.
function claimPaintedArmHosts(
	target: unknown,
	painted: Map<string, NonNullable<ServedBranchArm['events']>>,
	register: (element: object, record: ResumeArmRecordSet['events'][number]) => void,
): void {
	const chain: unknown[] = [];
	for (
		let node = target as SiblingNode | null | undefined;
		node && painted.size;
		node = node.parentNode
	) {
		chain.push(node);
		for (let sibling = node.previousSibling; sibling; sibling = sibling.previousSibling) {
			const data = sibling.nodeType === 8 ? sibling.data! : '';
			const events = painted.get(data);
			if (!events) continue;
			const armNodes: SiblingNode[] = [];
			for (
				let next = sibling.nextSibling;
				next && !(next.nodeType === 8 && next.data === `/${data}`);
				next = next.nextSibling
			)
				armNodes.push(next);
			const left = events.filter((record) => {
				const host = marklessElementAt({ childNodes: armNodes }, record.hostPath);
				if (!host || !chain.includes(host)) return true;
				register(host, { hostNodeId: '', ...record });
				return false;
			});
			if (left.length) painted.set(data, left);
			else painted.delete(data);
		}
	}
}

type ServedBranchArm = {
	readonly events?: ReadonlyArray<
		Omit<ResumeArmRecordSet['events'][number], 'hostNodeId'> & {
			readonly hostPath: ReadonlyArray<number>;
		}
	>;
};

type ArmMaterializeInput = {
	readonly root: ResumeDomElement;
	readonly startAnchor: ResumeDomComment;
	readonly endAnchor?: ResumeDomComment;
	readonly armRecords: ResumeArmRecordSet;
	readonly elementsByHostId?: ReadonlyMap<string, ResumeDomElement>;
	readonly disposed?: () => boolean;
};

// Registers one arm record set against the live DOM at (anchor offset +
// arm-relative index); records whose host did not render in this arm are
// skipped; arm-scoped branches resolve anchors in the arm's own census.
export function materializeArmRecords(input: ArmMaterializeInput) {
	const exhaustive = {
		locators: true,
		events: true,
		domUpdates: true,
		behaviors: true,
		elementHandles: true,
		keyedRepeats: true,
		branches: true,
		// Nested boundaries resolve their own anchors when they register.
		asyncBoundaries: true,
	} satisfies Record<keyof ResumeArmRecordSet, true>;
	void exhaustive;
	const byHostId = new Map<string, ResumeDomElement>(input.elementsByHostId);
	if (input.armRecords.locators.length) {
		const { elements, offset } = elementsAndAnchorOffset(
			input.root,
			input.startAnchor,
			input.armRecords.locators,
		);
		for (const locator of input.armRecords.locators) {
			const element = elements[offset + locator.index];
			const expected = locator.tagName.toLowerCase();
			const actual = element?.tagName.toLowerCase();
			if (!element || (expected !== '*' && actual !== expected)) {
				reportLostPlace(
					input.root,
					element
						? mismatchedElementLocatorError(locator, actual!)
						: missingElementLocatorError(locator),
					input.disposed?.(),
				);
				continue;
			}
			byHostId.set(locator.hostNodeId, element);
		}
	}
	// Records whose host did not render in this arm are skipped.
	const rendered = (record: { readonly hostNodeId: string }) => byHostId.has(record.hostNodeId);
	return {
		elementsByHostId: byHostId,
		events: input.armRecords.events.filter(rendered),
		domUpdates: (input.armRecords.domUpdates ?? []).filter(rendered),
		behaviors: input.armRecords.behaviors.filter(rendered),
		elementHandles: input.armRecords.elementHandles.filter(rendered),
		keyedRepeats: (input.armRecords.keyedRepeats ?? []).filter((repeat) =>
			byHostId.has(repeat.parentHostNodeId),
		),
		branches: materializeArmBranchRecords(input),
	};
}

// Resolves each flip record's anchor pair by position in the arm-local census.
// A missing anchor is a corrupt census — fail loud (D2), never register half a
// flip. A record with no index left to read passes through: an escalated record
// carries no anchors, and a caller that owns its own census — a client-minted
// row, counting its comments in its own fragment — hands over live ones.
function materializeArmBranchRecords(
	input: ArmMaterializeInput,
): ReadonlyArray<ResumeArmBranchRecord> {
	const records = input.armRecords.branches ?? [];
	if (!records.length) return [];
	const planned = (anchor: ResumeArmBranchRecord['startAnchor']) =>
		anchor as { readonly strategy?: string; readonly index?: number } | undefined;
	const lost = (error: Error): [] => {
		reportLostPlace(input.root, error, input.disposed?.());
		return [];
	};
	// A composed child's own branch arrives still spelling the index it counted in
	// its OWN module's census, which names nothing here; its anchors carry its page id.
	const composed = (record: ResumeArmBranchRecord) =>
		planned(record.startAnchor)?.strategy === 'dom-order-comment';
	const census = records.some(
		(record) => composed(record) || planned(record.startAnchor)?.index !== undefined,
	)
		? armBranchCommentCensus(input.root, input.startAnchor, input.endAnchor)
		: [];
	return records.flatMap((record): ResumeArmBranchRecord[] => {
		if (composed(record)) {
			const own = (mark: string) =>
				census.find(
					(comment) => commentText(comment) === `${mark}markless:branch:${record.id}`,
				);
			const startAnchor = own('');
			const endAnchor = own('/');
			if (!startAnchor || !endAnchor)
				return lost(missingComposedArmBranchAnchorError(record.id));
			return [{ ...record, startAnchor, endAnchor }];
		}
		const startIndex = planned(record.startAnchor)?.index;
		const endIndex = planned(record.endAnchor)?.index;
		if (startIndex === undefined || endIndex === undefined) return [record];
		// A branch nested in another's arm is found by name: planned indexes count siblings only.
		const named = (index: number, mark: string) =>
			[census[index], ...census].find(
				(comment) =>
					comment && commentText(comment) === `${mark}markless:arm-branch:${record.id}`,
			);
		const startAnchor = named(startIndex, '');
		const endAnchor = named(endIndex, '/');
		if (!startAnchor || !endAnchor) return lost(missingArmBranchAnchorError(record.id, startIndex));
		return [{ ...record, startAnchor, endAnchor }];
	});
}

function commentText(comment: ResumeDomComment): string {
	return comment.data ?? (comment as { readonly textContent?: string }).textContent ?? '';
}

function armBranchCommentCensus(
	root: ResumeDomElement,
	startAnchor: ResumeDomComment,
	endAnchor: ResumeDomComment | undefined,
): ReadonlyArray<ResumeDomComment> {
	const census: ResumeDomComment[] = [];
	let within = false;
	let done = false;
	(function visit(node: ResumeDomNode): void {
		if (done) return;
		if (node === startAnchor) {
			within = true;
			return;
		}
		if (endAnchor && node === endAnchor) {
			done = true;
			return;
		}
		if (within && node.nodeType === 8 && isArmBranchAnchorComment(node as ResumeDomComment)) {
			census.push(node as ResumeDomComment);
		}
		for (const child of node.childNodes ?? []) visit(child);
	})(root);
	return census;
}

function missingArmBranchAnchorError(id: string, index: number): Error {
	return runtimeResumeError(
		'MARKLESS_RESUME_LOCATOR_MISSING',
		`Arm-scoped branch ${id} expected an arm-branch comment anchor at arm-local index ${index}.`,
	);
}

function missingComposedArmBranchAnchorError(id: string): Error {
	return runtimeResumeError(
		'MARKLESS_RESUME_LOCATOR_MISSING',
		`Composed arm-scoped branch ${id} expected its own comment anchor pair inside this arm.`,
	);
}

type StreamedAnchor = ResumeDomComment & { __marklessServed?: ArrayLike<ResumeDomElement> };

// The elements an arm's locators count, and where the arm starts among them: the streamed arm's
// own list, else what the repair of a changed page found, else the pinned census, else the live page.
function elementsAndAnchorOffset(
	root: ResumeDomElement,
	anchor: ResumeDomComment,
	locators: ResumeArmRecordSet['locators'],
): { readonly elements: ArrayLike<ResumeDomElement | null>; readonly offset: number } {
	const own =
		(anchor as StreamedAnchor).__marklessServed ?? root.__marklessArmElements?.(anchor, locators);
	if (own) return { elements: own, offset: 0 };
	const elements: ResumeDomElement[] = [];
	let offset = -1;
	(function visit(node: ResumeDomNode): void {
		if (node === anchor && offset === -1) offset = elements.length;
		if (node.nodeType === 1) elements.push(node as ResumeDomElement);
		for (const child of node.childNodes ?? []) visit(child);
	})(root);
	// Missing anchor: past-the-end offset makes locator lookups fail loud.
	if (offset === -1) return { elements, offset: elements.length };
	// Indexes count the page as served: a nested boundary streamed in since keeps its served size in the pinned census.
	const served = root.__marklessCensus;
	const at = served && offset < elements.length ? served.indexOf(elements[offset]!) : -1;
	return at === -1 ? { elements, offset } : { elements: served!, offset: at };
}

/**
 * An IDREF outside the arms names a handle one arm binds, so the attribute is
 * earned exactly while that arm is the painted one. Keyed on the PAINTED arm,
 * never on what a materialization filed: the arm the render served is never
 * re-materialized, and a refresh repainting the same arm files no handle records
 * of its own. `handleReadId` keys both the site and the record's minted ids.
 */
export function syncBranchIdrefSites(
	elementsByHostId: ReadonlyMap<string, ResumeDomElement>,
	branch: ResumeBranchRecord,
	arm: number | undefined,
): void {
	for (const site of branch.idrefSites ?? []) {
		const host = elementsByHostId.get(site.hostNodeId);
		if (!host) continue;
		const id = branch.elementHandleIds?.[site.handleReadId];
		if (id !== undefined && arm === site.armIndex) host.setAttribute?.(site.attributeName, id);
		else host.removeAttribute?.(site.attributeName);
	}
}

/**
 * The one channel a flip has to a minted element() id: the id belongs to the
 * rendered widget and its instance token is a seed-map value no flip can reach,
 * so the render that served the arm resolved it onto the record. A composed
 * symbol's reads arrive with the instance path PREPENDED, which is why the
 * record's key is a SUFFIX of the id the symbol asks under rather than all of it.
 */
export function armElementHandleIdGraph(
	graph: RuntimeGraph,
	branch: ResumeBranchRecord,
): RuntimeGraph {
	const ids = branch.elementHandleIds;
	if (!ids) return graph;
	return {
		...graph,
		read(id: string, path: ReadonlyArray<string> = []) {
			for (const key in ids) if (id.endsWith(key)) return ids[key];
			return graph.read(id, path);
		},
	};
}
