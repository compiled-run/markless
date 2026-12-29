import type {
	ElementHandleRegistry,
	ResumeDomComment,
	ResumeDomElement,
	ResumeDomNode,
	ResumeKeyedRepeatRecord,
	ResumeViewRecord,
} from './resume-types.ts';
import {
	ambiguousElementHandleError,
	mismatchedElementLocatorError,
	missingElementLocatorError,
} from './inline/resume-errors.ts';
import { marklessElementAt, pageNodes } from './resume-anchor-census.ts';
import { censusElements, spliceCensus } from './resume-census.ts';
import { qualifiedElementHandleId } from './resume-handle-qualifier.ts';
import { PROTOCOL_LOCATOR_PATHS_ATTRIBUTE } from '../../serializer/src/protocol/locator-paths.ts';

declare const __MARKLESS_ROW_HANDLES__: boolean;

export function materializeDomLocators(
	root: ResumeDomElement,
	locators: ResumeViewRecord['locators'],
): Map<string, ResumeDomElement> {
	// The root shares a pinned census with wake chunks without adding an import edge.
	const elements = (root.__marklessCensus ??= (
			root.nodeType === 1
				? [root, ...censusElements(pageNodes(root))]
				: censusElements([root])
		) as ResumeDomElement[]),
		byHostId = new Map<string, ResumeDomElement>();
	for (const locator of locators) {
		const element = elements[locator.index];
		const expected = locator.tagName.toLowerCase(),
			actual = element?.tagName.toLowerCase();
		if (element && (expected === '*' || actual === expected)) {
			byHostId.set(locator.hostNodeId, element);
			continue;
		}
		const error = element
			? mismatchedElementLocatorError(locator, actual!)
			: missingElementLocatorError(locator);
		// Paths are measured off the served html, so a mismatch under them means the page changed since.
		if (!root.getAttribute?.(PROTOCOL_LOCATOR_PATHS_ATTRIBUTE))
			throw error;
		// A script outside Markless took this host: drop it alone so every other host still resumes.
		if (!import.meta.env?.DEV) globalThis.reportError?.(error);
		else
			void import('./resume-foreign-dom.ts').then(({ describeForeignChange }) => {
				error.message += describeForeignChange(root, elements, locator.index, element);
				globalThis.reportError?.(error);
			});
	}
	return byHostId;
}

// The instance path a composed subtree-scoped handle id carries, restated here
// for the reason fns/instance-scope.ts restates the serializer's grammar: the
// lean resume chunk strips one prefix rather than taking an import edge for it.
// No `m` here on purpose: the bare key is the module-space alias, and stripping
// an island segment would file two islands' rosters under one key.
const HANDLE_INSTANCE_PATH = /^(?:[cp]\d+:|r:[^:]*:)+(?=shared:)/;
const HOST_SCOPE = /r:[^:]*:|[cm]\d+:/g;
const hostScope = (hostNodeId: string) => hostNodeId.match(HOST_SCOPE)?.join('') ?? '';
const ROWS_ONLY = /^(?:r:[^:]*:)*$/;
// A component's own handle holds the elements of the reader's copy, and deeper only where the handle was handed on; a shared() id names its own reach.
function inOwnCopy(id: string, scope: string, ownScope: string, handed?: boolean): boolean {
	const own = ownScope.replace('/', '');
	return !id.startsWith('element:') || (scope.startsWith(own) && (handed || ROWS_ONLY.test(scope.slice(own.length))));
}

/**
 * One element per key, and a loud refusal when a key names more than one.
 *
 * A subtree-scoped handle is one element PER RENDERED WIDGET, so composition
 * qualifies its id with the rendered widget's own root path and the reading
 * handler asks with the same path. Every registration is filed under three keys
 * all the same: that qualified id, the id exactly as the module compiled it, and
 * the handle's name — the last two are how a handler standing outside every
 * instance of the family, and a compiled id no rendered widget owns, resolve.
 *
 * Which is why the multi-registration case throws instead of answering. Two
 * rendered widgets file the same compiled id and the same name; handing back
 * whichever registered last is the defect this registry exists to end, and it is
 * silent — the handler runs, touches a real element, and the wrong one moves.
 * A reader naming its host scope gets the one filing made from that scope.
 */
export function materializeElementHandles(
	root: ResumeDomElement,
	elementsByHostId: Map<string, ResumeDomElement>,
	handles: ResumeViewRecord['elementHandles'],
	// Row-owned handles are not registered: their elements are whatever the
	// repeat's live children hold at READ time, so a reorder or a removal needs
	// no bookkeeping to stay true. See rowMembers().
	keyedRepeats: ResumeViewRecord['keyedRepeats'] = [],
): ElementHandleRegistry {
	type Held = {
		readonly handleId: string;
		readonly keys: ReadonlyArray<string>;
		readonly element: ResumeDomElement;
		readonly scope: string;
		readonly handed: boolean;
	};
	// One element routinely carries more than one handle - a library part binds
	// its family's own, and the consumer binds theirs onto the same tag - so a
	// host holds a LIST. Filing one per host drops whichever registered first.
	const byKey = new Map<string, ResumeDomElement[]>(),
		heldByHostId = new Map<string, Held[]>();
	function unfile(held: Held): void {
		for (const key of held.keys) {
			const filed = byKey.get(key);
			if (!filed) continue;
			const at = filed.indexOf(held.element);
			if (at >= 0) filed.splice(at, 1);
			if (filed.length === 0) byKey.delete(key);
		}
	}
	function deleteHost(hostNodeId: string): void {
		const held = heldByHostId.get(hostNodeId);
		if (!held) return;
		for (const entry of held) unfile(entry);
		heldByHostId.delete(hostNodeId);
	}
	function register(
		hostNodeId: string,
		handle: { readonly handleId: string; readonly name: string; readonly plural?: boolean | 'handed' },
		element: ResumeDomElement,
		// The record that filed this handle, when its id is what names the rendered
		// widget: an arm's handles reach resume in module space, so the qualified key
		// the reading handler asks under has to be minted here.
		ownerRecordId?: string,
		graph?: unknown,
	): void {
		const handleId = qualifiedElementHandleId(handle.handleId, ownerRecordId, graph);
		const held = heldByHostId.get(hostNodeId) ?? [];
		// The same handle registered again on the same host replaces its own entry
		// rather than doubling it, which would read as two rendered widgets and
		// refuse. Every OTHER handle on that host stays exactly where it is.
		for (let index = held.length - 1; index >= 0; index--)
			if (held[index]!.handleId === handleId) {
				unfile(held[index]!);
				held.splice(index, 1);
			}
		// A component-local handle id names no instance; its host path does.
		const scope = hostScope(hostNodeId);
		const bare = handleId.replace(HANDLE_INSTANCE_PATH, '');
		const keys = [...new Set([handleId, bare, handle.name, scope + handleId])];
		// An array handle declares its plural-ness on the record, never on the key,
		// so a key minted here inherits it from the id it was minted from.
		if (handle.plural || pluralKeys.has(handle.handleId)) for (const key of keys) pluralKeys.add(key);
		for (const key of keys) {
			const filed = byKey.get(key);
			if (filed) filed.push(element);
			else byKey.set(key, [element]);
		}
		held.push({ handleId, keys, element, scope, handed: handle.plural === 'handed' });
		heldByHostId.set(hostNodeId, held);
	}
	// The keys that answer as a SET, declared at `element<T[]>()` and stamped on
	// every record the handle produced. Empty on a page with no array handle.
	const pluralKeys = new Set<string>(),
		rowHandles = (keyedRepeats ?? []).flatMap((repeat) =>
			(repeat.rowElementHandles ?? []).map((handle) => ({ ...handle, repeat })),
		);
	for (const handle of [...handles, ...rowHandles])
		if (handle.plural)
			for (const key of [
				handle.handleId,
				handle.handleId.replace(HANDLE_INSTANCE_PATH, ''),
				handle.name,
			])
				pluralKeys.add(key);
	for (const handle of handles) {
		const element = elementsByHostId.get(handle.hostNodeId);
		if (element) register(handle.hostNodeId, handle, element);
	}
	// Row members come from the list's runtime: the rows on screen.
	function rowMembers(id: string, ownScope: string): ResumeDomElement[] {
		const members: ResumeDomElement[] = [];
		for (const handle of rowHandles) {
			if (![handle.handleId, handle.handleId.replace(HANDLE_INSTANCE_PATH, ''), handle.name].includes(id))
				continue;
			if (!inOwnCopy(id, hostScope(handle.repeat.id), ownScope)) continue;
			const parent = elementsByHostId.get(handle.repeat.parentHostNodeId);
			const onScreen = parent?.__marklessRepeatRows?.get(handle.repeat.id);
			// Until its list wires, the parent's elements as served.
			for (const rowRoot of onScreen ? onScreen() : (parent?.childNodes ?? [])) {
				if (rowRoot.nodeType !== 1) continue;
				const member = marklessElementAt(rowRoot, handle.hostPath);
				if (member) members.push(member);
			}
		}
		return members;
	}
	return {
		// One key, one answer, and the DECLARATION decides which kind: an array
		// handle answers its live members in document order, every other handle
		// answers the one element and still refuses when a key names two.
		get(id, ownScope = '') {
			if (!pluralKeys.has(id)) {
				const filed = byKey.get(id);
				if (!filed?.length) return undefined;
				if (filed.length === 1) return connectedElement(root, filed[0]);
				const own = [...heldByHostId.values()]
					.flat()
					.filter((held) => held.scope === ownScope.replace('/', '') && held.keys.includes(id));
				if (own.length !== 1) throw ambiguousElementHandleError(id, filed.length);
				return connectedElement(root, own[0]!.element);
			}
			const live = new Set<ResumeDomElement>();
			const held = [...heldByHostId.values()]
				.flat()
				.filter((entry) => entry.keys.includes(id) && inOwnCopy(id, entry.scope, ownScope, entry.handed))
				.map((entry) => entry.element);
			for (const element of [...held, ...rowMembers(id, ownScope)]) {
				const connected = connectedElement(root, element);
				if (connected) live.add(connected);
			}
			return documentOrder([...live]);
		},
		register,
		deleteHost,
		...((typeof __MARKLESS_ROW_HANDLES__ === 'undefined' || __MARKLESS_ROW_HANDLES__) && {
			registerRows(repeats: ReadonlyArray<ResumeKeyedRepeatRecord>) {
				for (const repeat of repeats) {
					// The arm's next showing files its list under the same ids.
					if (
						rowHandles.some(
							(held) => held.repeat.id === repeat.id && held.repeat.parentHostNodeId === repeat.parentHostNodeId,
						)
					)
						continue;
					for (const handle of repeat.rowElementHandles ?? []) {
						rowHandles.push({ ...handle, repeat });
						if (handle.plural)
							for (const key of [handle.handleId, handle.handleId.replace(HANDLE_INSTANCE_PATH, ''), handle.name])
								pluralKeys.add(key);
					}
				}
			},
		}),
	};
}

// Document order asked of the document, not of the pinned census: rows the
// runtime moved or appended are not in the census. Hosts with no comparison
// (the node test doubles) keep insertion order; those doubles never reorder.
function documentOrder(elements: ResumeDomElement[]): ResumeDomElement[] {
	const compare = (elements[0] as { readonly compareDocumentPosition?: unknown } | undefined)
		?.compareDocumentPosition;
	if (typeof compare !== 'function') return elements;
	return elements.sort((left, right) =>
		// DOCUMENT_POSITION_FOLLOWING (4) means right comes after left.
		(left.compareDocumentPosition(right) & 4) !== 0
			? -1
			: 1,
	);
}

export function connectedElement(
	root: ResumeDomElement,
	element: ResumeDomElement | undefined,
): ResumeDomElement | undefined {
	return element && containsElement(root, element) ? element : undefined;
}
export function containsElement(root: ResumeDomElement, target: ResumeDomElement): boolean {
	if (root === target) return true;
	if (root.contains) return root.contains(target);
	for (const child of root.childNodes ?? [])
		if (child.nodeType === 1 && containsElement(child as ResumeDomElement, target)) return true;
	return false;
}
export function elementsBetweenAnchors(
	root: ResumeDomElement,
	startAnchor: ResumeDomComment,
	endAnchor: ResumeDomComment,
): Set<ResumeDomElement> {
	const inside = new Set<ResumeDomElement>();
	let within = false;
	function visit(node: ResumeDomNode): void {
		if (node === startAnchor) {
			within = true;
			return;
		}
		if (node === endAnchor) {
			within = false;
			return;
		}
		if (within && node.nodeType === 1) inside.add(node as ResumeDomElement);
		for (const child of node.childNodes ?? []) visit(child);
	}
	visit(root);
	return inside;
}
export function hostIdsInsideRemovedElements(
	elementsByHostId: Map<string, ResumeDomElement>,
	removed: Set<ResumeDomElement>,
): string[] {
	const ids: string[] = [];
	for (const [id, element] of elementsByHostId)
		for (const removedElement of removed)
			if (containsElement(removedElement, element)) {
				ids.push(id);
				break;
			}
	return ids;
}
export function spliceDomOrderCensus(
	root: ResumeDomElement,
	removed: Iterable<ResumeDomNode>,
	inserted: ReadonlyArray<ResumeDomNode>,
): void {
	const census = root.__marklessCensus;
	if (census) spliceCensus(census, removed, inserted);
}
