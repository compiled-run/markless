import { PROTOCOL_EVENT_HOST_ATTRIBUTE } from '../../../serializer/src/protocol-event-host.ts';
import { runtimeResumeError } from '../inline/resume-errors.ts';

type ServedRoot = {
	readonly __marklessServed?: ArrayLike<Element>;
	readonly __marklessCensus?: ReadonlyArray<unknown>;
};

// Loaded only once a page has lost an element to code outside Markless; each one is named once.
const named = new WeakSet<object>();

/** Whether Markless itself took this node, or one around it, out of the page. */
export function swappedOut(from: Node): boolean {
	for (let node: Node | null = from; node; node = node.parentNode)
		if ((node as { __marklessSwapped?: 1 }).__marklessSwapped) return true;
	return false;
}

/** An update found its element off the page. `still` tells one another script took from one Markless let go meanwhile. */
export async function reportTakenHost(root: unknown, element: unknown, still: () => boolean): Promise<void> {
	const host = element as Element;
	// A swap under way takes its elements out before it lets them go.
	await new Promise((done) => setTimeout(done));
	if (named.has(host) || host.isConnected || !(root as Element).isConnected || !still()) return;
	// Markless takes what it swaps off the census, or marks it where no census stands yet.
	if (!(root as ServedRoot).__marklessCensus?.includes(host) || swappedOut(host)) return;
	named.add(host);
	report(
		`Code outside Markless took ${describe(host)} out of the page or put a copy in its place, so what it shows no longer updates; the rest of the page does.`,
	);
}

/** A list's rows were not all where the server sent them: says so when one was taken out, not when nodes were only added. */
export function reportTakenRow(root: unknown, list: ArrayLike<unknown>, parentAt: number): Promise<void> | undefined {
	const taken = (Array.from(list) as Element[]).find(
		(element, at) => at > parentAt && !element.isConnected && !element.parentElement,
	);
	return taken && reportTakenHost(root, taken, () => true);
}

/** A block was to show other content, and the comment that marks its place is gone. */
export async function reportLostBlock(root: unknown, anchor: unknown, still: () => boolean): Promise<void> {
	const comment = anchor as Comment;
	await new Promise((done) => setTimeout(done));
	if (named.has(comment) || comment.parentNode || !(root as Element).isConnected) return;
	if (swappedOut(comment) || !still()) return;
	named.add(comment);
	report(
		`Code outside Markless took the comment <!--${comment.data}--> out of the page. It marks where a block goes, so that block no longer changes; the rest of the page does.`,
	);
}

/** An event reached no handler. Says so when the element it hit is a copy of one that has: a click on plain content is not. */
export function reportCopiedHost(input: {
	readonly root: unknown;
	readonly target: unknown;
	readonly eventName: string;
	/** Every element filed under its served record, on the page or taken out of it. */
	readonly hosts: Iterable<unknown>;
	readonly answers: (element: Element) => boolean;
}): boolean {
	const { root, eventName, answers } = input;
	// What left the page after the press is no copy on it.
	if (!(input.target as Element).isConnected) return false;
	const census = (root as ServedRoot).__marklessCensus;
	const taken = [...input.hosts].filter((host): host is Element => {
		const element = host as Element;
		return !element.isConnected && answers(element);
	});
	const served = new Set(Array.from((root as ServedRoot).__marklessServed ?? []));
	for (let at = input.target as Element | null; at && at !== root; at = at.parentElement) {
		if (named.has(at)) return true;
		if (census?.includes(at)) continue;
		const element = at;
		const copied =
			(served.size > 0 && !served.has(element) && namesRecord(element, eventName)) ||
			taken.some((host) => sameTag(host, element)) ||
			rowTwins(element, root as Element).some((twin) => sameTag(twin, element) && answers(twin));
		if (!copied) continue;
		named.add(element);
		report(
			`Code outside Markless replaced ${describe(element)} with a copy, so its ${eventName} handler no longer runs; the rest of the page answers.`,
		);
		return true;
	}
	return false;
}

function namesRecord(element: Element, eventName: string): boolean {
	return (element.getAttribute(PROTOCOL_EVENT_HOST_ATTRIBUTE) ?? '').split(';').some((entry) => {
		const [name, ref] = entry.split('!')[0]!.split(':');
		return name === eventName && !!ref;
	});
}

const openTag = (element: Element) =>
	(element.cloneNode?.(false) as Element | undefined)?.outerHTML;
const sameTag = (one: Element, other: Element) =>
	!!openTag(one) && openTag(one) === openTag(other);

// The elements at the same place in the rows beside this one's.
function rowTwins(element: Element, root: Element): Element[] {
	const twins: Element[] = [];
	const steps: number[] = [];
	for (let row = element; row !== root && row.parentElement; row = row.parentElement) {
		for (const beside of [row.previousElementSibling, row.nextElementSibling]) {
			let twin: Element | null | undefined = beside;
			for (const step of steps) twin = twin?.children[step];
			if (twin && steps.length) twins.push(twin);
		}
		steps.unshift(Array.from(row.parentElement.children ?? []).indexOf(row));
	}
	return twins;
}

function report(message: string): void {
	globalThis.reportError?.(runtimeResumeError('MARKLESS_RESUME_LOCATOR_MISSING', message));
}

/** An element as a reader can find it in the page's source: its tag and first attributes. */
export function describe(element: Element): string {
	const attributes = Array.from(element.attributes)
		// What a field holds is the visitor's, not the message's.
		.filter(({ name }) => name !== PROTOCOL_EVENT_HOST_ATTRIBUTE && name !== 'value')
		.slice(0, 3)
		.map((attribute) => ` ${attribute.name}="${attribute.value.slice(0, 40)}"`)
		.join('');
	return `<${element.localName}${attributes}>`;
}
