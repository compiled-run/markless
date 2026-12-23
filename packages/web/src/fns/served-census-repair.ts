import { PROTOCOL_LOCATOR_PATHS_DIGITS } from '../../../serializer/src/protocol-locator-paths-format.ts';
import { PROTOCOL_LOCATOR_PATHS_ATTRIBUTE } from '../../../serializer/src/protocol-locator-paths.ts';
import { decodeProtocolPayloadLists } from '@markless/serializer/record-templates';
import type { ProtocolViewPayload } from '@markless/serializer/protocol';
import { runtimeResumeError } from '../inline/resume-errors.ts';
import { pageNodes } from '../resume-anchor-census.ts';
import { describe, swappedOut } from './lost-host.ts';

type ArmLocators = ReadonlyArray<{ readonly index: number; readonly tagName: string }>;

type ShiftedRoot = Element & {
	__marklessCensus?: Array<Element | null>;
	__marklessShifted?: number;
	/** The records of each streamed arm, which arrive after the census. */
	__marklessKept?: Iterable<Element>;
	__marklessServed?: ArrayLike<Element>;
	/** An arm's located elements by served index. */
	__marklessArmElements?: (anchor: Comment, locators: ArmLocators) => ArrayLike<Element | null>;
};

/** One located element or ancestor as the server measured it. */
export type ServedLocatorPath = {
	readonly index: number;
	readonly parent: number;
	readonly siblings: number;
	readonly child: number;
	readonly tag: string;
};

export function decodeLocatorPaths(value: string): {
	readonly count: number;
	readonly entries: ServedLocatorPath[];
} {
	const [head = '', body = '', counts = ''] = value.split('|');
	const count = parseInt(head);
	const tags = head.slice(String(count).length).split(',');
	let at = 0;
	const read = (text: string) => {
		let number = 0;
		let scale = 1;
		let digit;
		while ((digit = PROTOCOL_LOCATOR_PATHS_DIGITS.indexOf(text[at++]!)) > 31) {
			number += (digit - 32) * scale;
			scale *= 32;
		}
		return number + digit * scale;
	};
	const entries: Array<ServedLocatorPath & { siblings: number }> = [];
	const parents: number[] = [];
	const stack = [0];
	for (let index = 0; at < body.length;) {
		stack.length -= read(body);
		const parent = stack[stack.length - 1]!;
		stack.push((index += read(body)));
		let place = parents.indexOf(parent);
		if (place < 0) place = parents.push(parent) - 1;
		entries.push({ index, parent, siblings: place, child: read(body), tag: tags[read(body)]! });
	}
	at = 0;
	const siblings = parents.map(() => read(counts));
	for (const entry of entries) entry.siblings = siblings[entry.siblings]!;
	return { count, entries };
}

/**
 * Runs before any locator is read, on a page code outside Markless changed before it woke. The census
 * already holds the page's own elements by reference; one changed before the boot ran is renumbered
 * first. Then every element whose children changed is told which of them the server sent, so an
 * address counted from the served page still finds its place, and what was taken out is reported.
 */
export function marklessRepairCensus(root: ShiftedRoot): void {
	const shifted = root.__marklessShifted;
	if (!shifted) return;
	root.__marklessShifted = 0;
	// Before the boot nothing told the page's elements from outside ones, so only a certain stranger is left out.
	root.__marklessArmElements = (anchor, locators) => servedArm(root, anchor, locators);
	const early = shifted === 1 ? renumberCensus(root) : undefined;
	const census = root.__marklessCensus;
	if (!census) return;
	const own = new Set<Node>(early ?? census.filter((element) => element !== null));
	const comments = document.createTreeWalker(root, NodeFilter.SHOW_COMMENT);
	for (let next = comments.nextNode(); next; next = comments.nextNode())
		for (const element of Array.from((next as StreamedAnchor).__marklessServed ?? [])) {
			own.add(element);
			if (!element.isConnected && !element.parentElement && !swappedOut(element))
				reportRemoved(element, () => false);
		}
	restoreScripts(root, [...census, ...(root.__marklessKept ?? [])]);
	const added = new Set<Node>();
	const changed = new Set<Node>();
	const ownParent = (node: Node): Node | null => {
		let parent = node.parentNode;
		while (parent && !own.has(parent)) parent = parent.parentNode;
		return parent;
	};
	for (const element of Array.from(root.querySelectorAll('*')))
		if (!own.has(element)) {
			added.add(element);
			changed.add(ownParent(element)!);
		}
	const removed = new Map<Node, Element[]>();
	const paths = root.getAttribute(PROTOCOL_LOCATOR_PATHS_ATTRIBUTE);
	const located = new Set(paths ? decodeLocatorPaths(paths).entries.map(({ index }) => index) : []);
	for (const [index, element] of census.entries()) {
		if (!element || element.isConnected || swappedOut(element) || ownParent(element)) continue;
		const parent = servedParent(census, own, index, element);
		changed.add(parent);
		removed.set(parent, [...(removed.get(parent) ?? []), element]);
		reportRemoved(element, () =>
			[...located].some((at) => census[at] && element.contains(census[at]!)),
		);
	}
	for (const parent of changed) {
		const gone = removed.get(parent) ?? [];
		const after = gone.map((element) => {
			let index = census.indexOf(element) + 1;
			while (
				index < census.length &&
				!(
					census[index] &&
					ownParent(census[index]!) === parent &&
					census[index]!.isConnected
				)
			)
				index++;
			return census[index];
		});
		(parent as OutsideParent).__marklessNodes = (withRemoved) => {
			const nodes: Node[] = [];
			(function visit(list: ArrayLike<Node>): void {
				for (const node of Array.from(list)) {
					if (!added.has(node)) nodes.push(node);
					// A wrapper put around served nodes stands for them; a translated text stays one node, but no element.
					else if ((node as Element).localName === 'font') {
						if (!withRemoved) nodes.push(node);
					} else if (
						Array.from((node as Element).querySelectorAll('*')).some((inner) =>
							own.has(inner),
						)
					)
						visit(node.childNodes);
				}
			})(parent.childNodes);
			if (withRemoved)
				for (const [at, element] of gone.entries()) {
					if (element.parentNode) continue;
					const before = nodes.indexOf(after[at]!);
					nodes.splice(before < 0 ? nodes.length : before, 0, element);
				}
			return nodes;
		};
	}
}

type StreamedAnchor = Comment & { readonly __marklessServed?: ArrayLike<Element> };
type OutsideParent = Node & { __marklessNodes?: (withRemoved?: boolean) => ArrayLike<Node> };

// Data scripts are read by the wake; one taken out of the page is put back, and a script that ran does not run again.
function restoreScripts(root: Element, census: ReadonlyArray<Element | null>): void {
	for (const element of census)
		if (
			element?.localName === 'script' &&
			!element.isConnected &&
			/^@?markless\//.test((element as HTMLScriptElement).type)
		)
			root.append(element);
}

// Every element between an arm's comments, in order.
function elementsBetween(start: Comment): Element[] {
	const found: Element[] = [];
	for (let node = start.nextSibling; node; node = node.nextSibling)
		if ((node as Comment).data === `/${start.data}`) break;
		else if (node.nodeType === 1)
			found.push(node as Element, ...Array.from((node as Element).querySelectorAll('*')));
	return found;
}

// The nearest served elements around the anchor bound where the arm began; what was taken out between them is told apart by tag.
function servedArm(
	root: ShiftedRoot,
	anchor: Comment,
	locators: ArmLocators,
): Array<Element | null> {
	const served = root.__marklessCensus!;
	const place = new Map(served.map((element, index) => [element, index]));
	let from = 0;
	let to = served.length;
	for (const element of Array.from(root.querySelectorAll('*'))) {
		const at = place.get(element);
		if (at === undefined) continue;
		if (anchor.compareDocumentPosition(element) & 2) from = at + 1;
		else {
			to = at;
			break;
		}
	}
	const fits = (start: number) =>
		locators.filter(
			({ index, tagName }) => served[start + index]?.localName === tagName.toLowerCase(),
		).length;
	let best = to;
	for (let at = to; at-- > from;) if (fits(at) > fits(best)) best = at;
	return served.slice(best);
}

// Between the served elements before and after it, the innermost parent holding a sibling of its kind, else the one the next element has.
function servedParent(
	census: ReadonlyArray<Element | null>,
	own: ReadonlySet<Node>,
	index: number,
	element: Element,
): Node {
	const before: Element[] = [];
	let previous = index - 1;
	while (previous > 0 && !census[previous]?.isConnected) previous--;
	for (let node = census[previous] ?? null; node; node = node.parentElement) before.push(node);
	let next = index + 1;
	while (next < census.length && (!census[next]?.isConnected || element.contains(census[next]!)))
		next++;
	const outer = census[next]?.parentElement;
	const reach =
		outer && before.includes(outer) ? before.slice(0, before.indexOf(outer) + 1) : before;
	const alike = reach.find((parent) =>
		Array.from(parent.children).some(
			(child) => own.has(child) && child.localName === element.localName,
		),
	);
	return alike ?? (outer && before.includes(outer) ? outer : (before[0] ?? census[0]!));
}

// Says once per part taken out what it was, when it held something Markless keeps current.
function reportRemoved(element: Element, located: () => boolean): void {
	// A script that ran and a rule that applied have done their work; data scripts were put back.
	if (element.matches('script, style, link, meta, template')) return;
	const live =
		located() ||
		element.matches('[m\\:on]') ||
		element.querySelector('[m\\:on]') ||
		Array.from(element.childNodes).some((node) => node.nodeType === 8);
	const message = `Code outside Markless took ${describe(element)} out of the page before the page woke. What it showed and handled is gone; the rest of the page answers.`;
	if (live) globalThis.reportError?.(runtimeResumeError('MARKLESS_RESUME_LOCATOR_MISSING', message));
	else console.warn(message);
}

/**
 * Renumbers the census of a page changed before its boot listed it. An element carrying a ref to its
 * event record is known for certain, and so are its ancestors; every other located element is placed
 * among its parent's children, between the known ones, where the fewest nodes must have come or gone.
 * Two places that explain the page equally well are no place: that element is lost, never guessed.
 */
function renumberCensus(root: ShiftedRoot): Element[] | undefined {
	const value = root.getAttribute(PROTOCOL_LOCATOR_PATHS_ATTRIBUTE);
	const list = root.__marklessCensus;
	if (!list || !value) return;
	const { count, entries } = decodeLocatorPaths(value);
	// Page translation is the one outsider with a tag no page serves by accident.
	const translated = !entries.some((entry) => entry.tag === 'font');
	const live = list.filter((element) => !(translated && element?.localName === 'font'));
	const inside = new Set(live);
	const byIndex = new Map(entries.map((entry) => [entry.index, entry]));
	const located = new Map<number, Element>([[0, root]]);
	const served = new Map<Element | null, number>([[root, 0]]);
	const take = (index: number, element: Element) => {
		located.set(index, element);
		served.set(element, index);
	};
	for (const [index, element] of referredHosts(root)) {
		let entry = byIndex.get(index);
		let node: Element | null = element;
		while (entry && node && node !== root && !located.has(entry.index) && !served.has(node)) {
			if (node.localName === entry.tag && inside.has(node)) {
				take(entry.index, node);
				entry = byIndex.get(entry.parent);
			} else if (node === element) break;
			node = node.parentElement;
		}
	}
	const kids = new Map<number, ServedLocatorPath[]>();
	for (const entry of entries) kids.set(entry.parent, [...(kids.get(entry.parent) ?? []), entry]);
	// How well an element's children fit the ones served under this entry; 0 when they share nothing.
	const fit = (candidate: Element, index: number) => {
		const own = kids.get(index);
		if (!own) return 1;
		return (
			own.filter((kid) => candidate.children[kid.child]?.localName === kid.tag).length +
			(candidate.children.length === own[0]!.siblings ? 1 : 0)
		);
	};
	const pageChildren = servedPageChildren(root);
	const strangers = new Set<Element>();
	for (const entry of entries) {
		const group = kids.get(entry.parent)!;
		if (group[0] === entry && located.has(entry.parent)) {
			const children = (
				entry.parent ? Array.from(located.get(entry.parent)!.children) : pageChildren
			).filter((child) => inside.has(child));
			const places = align(
				group.map(({ index, child, tag }) => {
					const pinned = located.get(index);
					return {
						at: child,
						fits: (element) =>
							pinned
								? element === pinned
								: !served.has(element) &&
									element.localName === tag &&
									fit(element, index) > 0,
						pinned: !!pinned,
					};
				}),
				children,
				entry.siblings,
			);
			for (const [at, element] of places.entries())
				if (element && !located.has(group[at]!.index)) take(group[at]!.index, element);
		}
		if (located.has(entry.index)) continue;
		// Moved among its siblings: the only one of its tag nobody else is, when nobody else is looking for one.
		const siblings = located.has(entry.parent)
			? Array.from(entry.parent ? located.get(entry.parent)!.children : pageChildren)
			: [];
		const alike = siblings.filter(
			(child) => inside.has(child) && !served.has(child) && child.localName === entry.tag,
		);
		const wanted = group.filter((kid) => kid.tag === entry.tag && !located.has(kid.index));
		if (alike.length === 1 && wanted.length === 1) {
			take(entry.index, alike[0]!);
			continue;
		}
		// Moved to another parent, or its own children changed too: the one element whose children fit best, never a guess between equals.
		let found: Element | undefined;
		let best = 0;
		if (kids.has(entry.index))
			for (const candidate of live) {
				if (!candidate || served.has(candidate) || candidate.localName !== entry.tag)
					continue;
				const score = fit(candidate, entry.index);
				if (score > best) [best, found] = [score, candidate];
				else if (score === best) found = undefined;
			}
		if (found) take(entry.index, found);
	}
	for (const [parent, group] of kids) {
		const element = located.get(parent);
		if (!element) continue;
		const children = parent ? Array.from(element.children) : pageChildren;
		// Where two neighbours were served side by side, whatever stands between them came from outside.
		const known = [
			{ child: -1, at: -1 },
			...group.flatMap(({ index, child }) => {
				const at = children.indexOf(located.get(index)!);
				return at < 0 ? [] : [{ child, at }];
			}),
			{ child: group[0]!.siblings, at: children.length },
		];
		for (const [place, next] of known.entries()) {
			const before = known[place - 1];
			if (before && next.child === before.child + 1)
				for (const child of children.slice(before.at + 1, next.at))
					if (!served.has(child)) strangers.add(child);
		}
	}
	const census: Array<Element | null> = Array(count).fill(null);
	let next = 0;
	for (const element of live) {
		if (element && !served.has(element) && strangerAbove(element, strangers, served)) continue;
		const index = served.get(element);
		if (index !== undefined) next = index;
		else {
			while (byIndex.has(next) && !located.has(next)) next++;
			if (next >= census.length || located.has(next)) continue;
		}
		census[next++] = element;
	}
	const gone = count - live.length;
	if (gone > 0)
		console.warn(
			`Code outside Markless took ${gone} of the ${count} elements the server sent out of the page while it loaded. Parts that need them no longer update; the rest of the page does.`,
		);
	list.length = 0;
	for (const element of census) list.push(element);
	root.__marklessArmElements = (anchor, locators) => {
		const placed: Element[] = [];
		const found = align(
			locators.map(({ index, tagName }) => ({
				at: index,
				fits: (element) => element.localName === tagName.toLowerCase(),
			})),
			elementsBetween(anchor).filter((element) => inside.has(element)),
		);
		for (const [at, element] of found.entries())
			if (element) placed[locators[at]!.index] = element;
		return placed;
	};
	return live.filter(
		(element): element is Element =>
			!!element && (served.has(element) || !strangerAbove(element, strangers, served)),
	);
}

function strangerAbove(
	element: Element,
	strangers: ReadonlySet<Element>,
	served: ReadonlyMap<Element | null, number>,
): boolean {
	for (let node: Element | null = element; node && !served.has(node); node = node.parentElement)
		if (strangers.has(node)) return true;
	return false;
}

type Served = {
	readonly at: number;
	readonly pinned?: boolean;
	readonly fits: (element: Element) => boolean;
};

/**
 * Finds served elements among live ones in order: the cheapest reading of what came and went between
 * them. Undefined for one that is gone, or that two equally cheap readings put at different places.
 */
export function align(
	served: ReadonlyArray<Served>,
	live: ReadonlyArray<Element>,
	size?: number,
): Array<Element | undefined> {
	const GONE = 1.5;
	const KEPT = 48;
	type Path = { readonly at: number; readonly before: Path } | null;
	type Reading = {
		readonly cost: number;
		readonly shift: number;
		readonly at: number;
		readonly path: Path;
	};
	const run = (last: boolean): number[] => {
		const cheaper = (a: Reading, b: Reading) =>
			a.cost - b.cost || (last ? b.at - a.at : a.at - b.at);
		let readings: Reading[] = [{ cost: 0, shift: 0, at: -1, path: null }];
		for (const one of served) {
			const places: number[] = [];
			for (const [at, element] of live.entries()) if (one.fits(element)) places.push(at);
			// One reading per place reached: what comes after depends on nothing else.
			const next = new Map<number, Reading>();
			const add = (cost: number, shift: number, at: number, path: Path) => {
				const known = next.get(at);
				if (!known || cost < known.cost || (last && cost === known.cost))
					next.set(at, { cost, shift, at, path });
			};
			for (const { cost, shift, at: from, path } of readings) {
				add(cost + GONE, shift, from, { at: -1, before: path });
				for (const at of places)
					if (at > from)
						add(
							cost + Math.abs(at - one.at - shift) - (one.pinned ? live.length : 0),
							at - one.at,
							at,
							{ at, before: path },
						);
			}
			readings = [...next.values()].sort(cheaper).slice(0, KEPT);
		}
		if (size !== undefined)
			readings = readings.map((reading) => ({
				...reading,
				cost: reading.cost + Math.abs(live.length - size - reading.shift),
			}));
		const found: number[] = [];
		for (let step = readings.sort(cheaper)[0]!.path; step; step = step.before)
			found.unshift(step.at);
		return found;
	};
	const first = run(false);
	const last = run(true);
	return first.map((at, index) => (at === last[index] ? live[at] : undefined));
}

// Page hosts whose `m:on` names a record in the served events: the record names the host, whatever moved around it.
function referredHosts(root: ShiftedRoot): Array<[number, Element]> {
	const text = Array.from(root.__marklessServed ?? []).find(
		(element) => (element as HTMLScriptElement).type === 'markless/view',
	)?.textContent;
	if (!text) return [];
	const view = decodeProtocolPayloadLists<ProtocolViewPayload>('markless/view', JSON.parse(text));
	const locators = new Map((view.locators ?? []).map((locator) => [locator.hostNodeId, locator]));
	const seen = new Map<number, Element | null>();
	for (const element of Array.from(root.__marklessServed!))
		for (const entry of element.getAttribute('m:on')?.split(';') ?? []) {
			const [name, ref] = entry.split('!')[0]!.split(':');
			const record = ref ? view.events?.[Number(ref)] : undefined;
			const locator = record?.eventName === name && locators.get(record!.hostNodeId);
			if (!locator || element.localName !== locator.tagName.toLowerCase()) continue;
			// A copy put beside the original carries the same ref: then neither is certain.
			const known = seen.get(locator.index);
			seen.set(locator.index, known === undefined || known === element ? element : null);
		}
	return [...seen].filter((pair): pair is [number, Element] => pair[1] !== null);
}

/** The container's element children that are the page's, where served child places count. */
export function servedPageChildren(root: Element): Element[] {
	return pageNodes<Node>(root).filter((node): node is Element => node.nodeType === 1);
}
