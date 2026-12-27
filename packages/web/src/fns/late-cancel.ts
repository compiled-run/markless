import type { RuntimeGraph } from '@markless/runtime';
import { marklessControlEditsRead } from '../control-edit-hold.ts';
import { runSyncPolicyActions, type SyncPolicyGraph } from '../inline/sync-policy-core.ts';
import { getAlreadyResumedPayload } from '../payload-resume-registry.ts';
import { marklessElementAt, pageCommentCensus } from '../resume-anchor-census.ts';
import { boundaryArmRecordSet, materializeArmRecords } from '../resume-arm-records.ts';
import type { SsrRenderOutput } from '../render-to-string.ts';
import type {
	ResumeArmRange,
	ResumeArmRecordSet,
	ResumeArmRegistration,
	ResumeBranchRecord,
	ResumeDomElement,
	ResumeDomNode,
	ResumeEventRecord,
	ResumeKeyedRepeatRecord,
} from '../resume-types.ts';

type Policy = ResumeEventRecord['syncPolicy'];
type Resumed = NonNullable<ReturnType<typeof getAlreadyResumedPayload>>;
type Press = {
	readonly target: ResumeDomElement;
	readonly eventName: string;
	readonly root: Root;
	readonly graph: RuntimeGraph;
	readonly runtime: Resumed['runtime'];
};
type View = Pick<Resumed['decoded']['view'], 'asyncBoundaries' | 'branches' | 'keyedRepeats'>;
/** What a page the browser drew leaves on its root: how it was drawn until its runtime starts, then the runtime. */
type Drawn =
	| {
			readonly view: View;
			readonly graph: RuntimeGraph;
			readonly runtime: Resumed['runtime'];
			/** Makes the page's root listen for an event type, which it otherwise does once the block is wired. */
			readonly listen?: (eventName: string) => void;
	  }
	| {
			readonly view: View;
			readonly graph: SyncPolicyGraph;
			readonly runtime?: undefined;
			readonly anchors: NonNullable<SsrRenderOutput['structure']>['anchors'] | undefined;
	  };
export type BrowserDrawnRoot = { __marklessDrawn?: Drawn };
type Root = ResumeDomElement &
	BrowserDrawnRoot & { __marklessArmRegistering?: Set<ResumeArmRegistration> };
type ArmRecords = ReturnType<typeof materializeArmRecords>;
type Addressed = Pick<ResumeEventRecord, 'eventName' | 'syncPolicy'> & {
	readonly hostPath: ReadonlyArray<number>;
	readonly arm?: unknown;
};

const cancelled = new Set<string>();

/**
 * Cancels a press in a block at the press itself, when the block's handlers are wired only after it returned.
 * Only a page whose analysis found such a handler names this module; it hears the press before the page's root does.
 */
export function hearLateCancels(eventNames: ReadonlyArray<string>): void {
	for (const eventName of eventNames)
		if (!cancelled.has(eventName)) {
			cancelled.add(eventName);
			addEventListener(eventName, hear, true);
		}
}

function hear(event: Event): void {
	const { target } = event;
	if (!isElement(target)) return;
	// The page's root is the element that holds what the runtime resumed or the browser drew.
	let root: Root | null | undefined = target;
	let page: Drawn | undefined;
	while (root && !(page = pageAt(root))) root = root.parentElement;
	if (!root || !page) return;
	if (!page.runtime)
		return cancel(drawnRowCancel(root, page, target, event.type), page.graph, event);
	const { graph, runtime } = page;
	const { asyncBoundaries, branches = [], keyedRepeats = [] } = page.view;
	const press: Press = { target, eventName: event.type, root, graph, runtime };
	const shown = branches.flatMap(({ id }) => runtime.getBranch(id) ?? []);
	holdFlip(root, shown, target, graph.pendingFlush?.());
	const policy =
		first(shown, (branch) => branchCancel(branch, keyedRepeats, press)) ??
		first(keyedRepeats, (repeat) => rowCancel(runtime.getElement(repeat.parentHostNodeId), repeat, press)) ??
		first([...shown, ...asyncBoundaries.flatMap(({ id }) => runtime.getAsyncBoundary(id) ?? [])], (range) =>
			armCancel(range, undefined, press),
		);
	// The press is still on its way down to the root.
	if (policy) page.listen?.(event.type);
	cancel(policy, graph, event);
}

function pageAt(root: Root): Drawn | undefined {
	if (root.__marklessDrawn) return root.__marklessDrawn;
	const resumed = getAlreadyResumedPayload(root);
	return (
		resumed && { view: resumed.decoded.view, graph: resumed.graph, runtime: resumed.runtime }
	);
}

function cancel(policy: Policy, graph: SyncPolicyGraph, event: Event): void {
	if (!policy) return;
	marklessControlEditsRead(event);
	runSyncPolicyActions(cancelsOf(policy), graph, event as never);
}

/** The cancel in the `@if` of a row as the browser first drew it: the render noted which arm each row shows, in page order. */
function drawnRowCancel(
	root: Root,
	{ view, anchors = [] }: Extract<Drawn, { readonly runtime?: undefined }>,
	target: ResumeDomElement,
	eventName: string,
): Policy {
	const comments = pageCommentCensus({ childNodes: root.childNodes });
	return first(view.keyedRepeats ?? [], ({ id, rowEvents, rowTemplate }) =>
		first(rowEvents, ({ arm, hostPath, syncPolicy, ...event }) => {
			const branch = arm && rowTemplate?.branchSlots?.[arm.slot];
			if (!branch || !syncPolicy || event.eventName !== eventName) return undefined;
			const anchorId = id.slice(0, id.lastIndexOf('repeat:')) + branch.branchId;
			const drawn = anchors.filter((anchor) => anchor.id === anchorId);
			const starts = comments.filter(({ data }) => data === `markless:branch:${anchorId}`);
			const ends = comments.filter(({ data }) => data === `/markless:branch:${anchorId}`);
			for (const [at, startAnchor] of starts.entries()) {
				if (drawn[at]?.arm !== arm.arm) continue;
				const host = marklessElementAt(
					{ childNodes: nodesBetween({ startAnchor, endAnchor: ends[at]! }) },
					hostPath,
				);
				if (host?.contains?.(target)) return syncPolicy;
			}
			return undefined;
		}),
	);
}

/** Only the cancels: a press stopped here, above the page's root, would never reach the handler that stops it. */
function cancelsOf(policy: NonNullable<Policy>): NonNullable<Policy> {
	if ('branches' in policy) return { branches: policy.branches.map(cancelOf) };
	return policy.when.type === 'submits-in-place' ? policy : cancelOf(policy);
}

const cancelOf = <Branch extends { readonly actions: ReadonlyArray<string> }>(branch: Branch): Branch => ({
	...branch,
	actions: branch.actions.filter((action) => action === 'preventDefault'),
});

const isElement = (target: unknown): target is ResumeDomElement => target instanceof Element;

/** A press in an `@if` this pass is showing waits for the pass, which wires the handlers and the lists in it. */
function holdFlip(
	root: Root,
	branches: ReadonlyArray<ResumeBranchRecord>,
	target: ResumeDomElement,
	landing: Promise<void> | undefined,
): void {
	const holds = (node: unknown) =>
		branches.some((branch) =>
			nodesBetween(branch).some((own) => own.nodeType === 1 && (own as ResumeDomElement).contains?.(node as ResumeDomElement)),
		);
	if (!landing || !holds(target)) return;
	const registering = (root.__marklessArmRegistering ??= new Set());
	const done = () => {
		registering.delete(entry);
		return true;
	};
	const entry: ResumeArmRegistration = { settled: landing.then(done, done), holds };
	registering.add(entry);
}

/** The cancel at a press for a row, a nested `@if` or a nested `@try` of the arm this range shows, wired or not. */
function armCancel(range: ResumeArmRange | undefined, served: ResumeArmRecordSet | null | undefined, press: Press): Policy {
	if (!range) return undefined;
	// The runtime leaves an arm's hosts on its start anchor in the step that draws it; an arm it has not reached yet still holds its addresses.
	const arm =
		(range.startAnchor as { readonly __marklessArmRecords?: ArmRecords }).__marklessArmRecords ??
		(served && materializeArmRecords({ root: press.root, ...range, armRecords: served }));
	if (!arm) return undefined;
	const branches = (arm.branches as ReadonlyArray<ResumeBranchRecord>).filter(
		(branch) =>
			(branch.takenArm !== undefined || branch.testReads?.length) && branch.startAnchor && 'nodeType' in branch.startAnchor,
	);
	return (
		first(arm.events, (event) => {
			const host = event.syncPolicy && event.eventName === press.eventName && arm.elementsByHostId.get(event.hostNodeId);
			return host && host.contains?.(press.target) ? event.syncPolicy : undefined;
		}) ??
		first(arm.keyedRepeats, (repeat) => rowCancel(arm.elementsByHostId.get(repeat.parentHostNodeId), repeat, press)) ??
		first(branches, (branch) => branchCancel(branch, arm.keyedRepeats, press, branch.takenArm)) ??
		first(branches, (branch) => (branch.servedArmRecords ? armCancel(branch, branch.servedArmRecords, press) : undefined)) ??
		first(arm.asyncBoundaries ?? [], (nested) =>
			armCancel(
				press.runtime.getAsyncBoundary(nested.id) ?? nestedRange(range, nested),
				boundaryArmRecordSet(nested.armRecords),
				press,
			),
		)
	);
}

/** A nested `@try` the runtime has not registered yet, found as registering it does: by its place among the arm's comments. */
function nestedRange(range: ResumeArmRange, nested: NonNullable<ArmRecords['asyncBoundaries']>[number]): ResumeArmRange | undefined {
	const comments = pageCommentCensus({ childNodes: nodesBetween(range) });
	const startAnchor = comments[nested.startAnchor.index];
	const endAnchor = comments[nested.endAnchor.index];
	return startAnchor && endAnchor && { id: nested.id, startAnchor, endAnchor };
}

function first<Item>(items: Iterable<Item>, policyOf: (item: Item) => Policy): Policy {
	for (const item of items) {
		const policy = policyOf(item);
		if (policy) return policy;
	}
	return undefined;
}

function rowCancel(
	parent: ResumeDomElement | undefined,
	repeat: ResumeKeyedRepeatRecord | undefined,
	{ target, eventName }: Press,
): Policy {
	let row: ResumeDomElement | null | undefined = parent && target;
	while (row && row.parentElement !== parent) row = row.parentElement;
	return row && repeat ? addressedCancel(row, repeat.rowEvents, target, eventName) : undefined;
}

function branchCancel(
	branch: ResumeBranchRecord,
	lists: ReadonlyArray<ResumeKeyedRepeatRecord>,
	press: Press,
	arm = readBranchArm(press.graph, branch),
): Policy {
	const shown = branch.armRecords?.[arm];
	if (!shown) return undefined;
	const content = { childNodes: nodesBetween(branch) };
	return (
		addressedCancel(content, shown.events, press.target, press.eventName) ??
		first(shown.repeatParents ?? [], ({ repeatId, parentHostPath }) =>
			rowCancel(
				marklessElementAt(content, parentHostPath),
				lists.find((repeat) => repeat.id === repeatId),
				press,
			),
		)
	);
}

function addressedCancel(
	from: unknown,
	events: ReadonlyArray<Addressed>,
	target: ResumeDomElement,
	eventName: string,
): Policy {
	return events.find((event) => {
		// A row's own @if spells its addresses from inside that arm.
		if (!event.syncPolicy || event.arm || event.eventName !== eventName) return false;
		const host = marklessElementAt(from, event.hostPath);
		return !!host?.contains?.(target);
	})?.syncPolicy;
}

// The helpers below restate small ones of the runtime: exporting those would cost every page that loads it.

function readBranchArm(graph: RuntimeGraph, branch: ResumeBranchRecord): number {
	const read = branch.testReads[0];
	if (!read) return -1;
	const value = graph.read(read.graphNodeId, read.path);
	if (!branch.armTests) return value ? 0 : 1;
	const matched = branch.armTests.findIndex((test) => test !== null && test === value);
	return matched < 0 ? branch.armTests.indexOf(null) : matched;
}

type Linked = ResumeDomNode & { readonly nextSibling?: Linked | null };

function nodesBetween({ startAnchor, endAnchor }: Pick<ResumeArmRange, 'startAnchor' | 'endAnchor'>): ResumeDomNode[] {
	const nodes: ResumeDomNode[] = [];
	for (let node = (startAnchor as Linked).nextSibling; node && node !== endAnchor; node = node.nextSibling) nodes.push(node);
	return nodes;
}
