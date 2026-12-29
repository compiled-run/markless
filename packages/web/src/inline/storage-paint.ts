// Serialized into the page head as text: keep it free of imports and outer names.

/** The property the head script sets on the page's resumer script, which then skips the wake that corrects saved values. */
export const STORAGE_PAINTED_PROPERTY = '__mPainted';
/** The attribute every page's inline resumer script carries. */
export const INLINE_RESUMER_ATTRIBUTE = 'data-async-resumer';

/** How one spot's text is worked out from the saved value: as is, inside fixed text, or from a table. */
export type StoragePaintValue =
	| 0
	| { readonly f: readonly [before: string, after: string, empty: string] }
	| { readonly t: Readonly<Record<string, unknown>>; readonly o: unknown };

/** One spot: the key's index, what it writes (0 text, 1 attribute, 2 property), its argument, its value. */
export type StoragePaintSpot = readonly [
	key: number,
	op: 0 | 1 | 2,
	argument: string | number | null,
	value: StoragePaintValue,
];

/** What the page is for one saved value when an `@if` shows another arm there. */
export type StoragePaintCase =
	| 0
	| readonly [
			arms: ReadonlyArray<readonly [start: string, end: string, html: string]>,
			scripts: ReadonlyArray<readonly [type: string, text: string]>,
			paths: string | null,
	  ];

export type StoragePaintPlan = readonly [
	keys: ReadonlyArray<readonly [key: string, fallback: string, cell: string]>,
	spots: ReadonlyArray<StoragePaintSpot>,
	structure:
		| readonly [
				key: number,
				values: ReadonlyArray<string>,
				cases: ReadonlyArray<StoragePaintCase>,
		  ]
		| 0,
	names: readonly [
		spot: string,
		painting: string,
		container: string,
		paths: string,
		state: string,
		resumer: string,
		painted: string,
	],
];

/** Fills in a prerendered page's saved values as it is parsed: attributes on arrival, text once its element closes, arms and records swapped. */
export function marklessStoragePaint(slotKey: string, plan: StoragePaintPlan): void {
	const slot = (globalThis as Record<symbol, Record<string, string> | undefined>)[
		Symbol.for(slotKey)
	];
	const [keys, spots, structure, [spotName, paintingName, containerName, pathsName, stateType, resumerName, paintedName]] =
		plan;
	if (!slot) return;
	const saved = keys.map(([key, fallback]) => (Object.hasOwn(slot, key) ? slot[key]! : fallback));
	if (saved.every((value, index) => value === keys[index]![1])) return;
	// A key into a fixed object that names one of Object's own members reads that member, which no table holds.
	if (saved.some((value) => value in Object.prototype)) return;
	const root = document.documentElement;
	let shown: StoragePaintCase = 0;
	if (structure) {
		const at = structure[1].indexOf(saved[structure[0]]!);
		shown = structure[2][at < 0 ? structure[1].length : at] ?? 0;
	}
	const arms = new Map((shown ? shown[0] : []).map((arm) => [arm[0], arm]));
	const scripts = new Map(shown ? shown[1] : []);
	const late: Array<readonly [Element, () => void]> = [];
	let container: Element | undefined;
	const open: Array<{ last: Node; readonly end: string }> = [];
	const text = (spot: StoragePaintSpot): unknown => {
		const value = saved[spot[0]]!;
		const rule = spot[3];
		if (!rule) return value;
		if ('f' in rule) return value === '' ? rule.f[2] : rule.f[0] + value + rule.f[1];
		return Object.hasOwn(rule.t, value) ? rule.t[value] : rule.o;
	};
	const write = (element: Element, spot: StoragePaintSpot) => {
		const value = text(spot);
		if (spot[1] === 1) {
			if (value === null) element.removeAttribute(spot[2] as string);
			else element.setAttribute(spot[2] as string, value as string);
		} else if (spot[1] === 2) {
			const control = element as Element & Record<string, unknown> & { __mW?: Map<string, unknown> };
			control[spot[2] as string] = value;
			// Noted as any write of the page, so that a loaded page does not take it for the visitor's edit.
			if (/^(value|checked)$/.test(spot[2] as string)) (control.__mW ??= new Map()).set(spot[2] as string, value);
		} else if (spot[2] === null) element.textContent = value as string;
		else {
			const nodes = element.childNodes;
			const at =
				(spot[2] as number) < 0 ? nodes.length + (spot[2] as number) : (spot[2] as number);
			const found = nodes[at];
			if (found?.nodeType === 3) (found as Text).data = value as string;
			else
				element.insertBefore(
					document.createTextNode(value as string),
					((spot[2] as number) < 0 ? nodes[at + 1] : found) ?? null,
				);
		}
	};
	const deepest = () => {
		let node: Node = root;
		while (node.lastChild) node = node.lastChild;
		return node;
	};
	const sweep = () => {
		for (let index = open.length; index--;) {
			const range = open[index]!;
			for (let next = range.last.nextSibling; next; next = range.last.nextSibling) {
				if (next.nodeType === 8 && (next as Comment).data === range.end) {
					open.splice(index, 1);
					break;
				}
				next.remove();
			}
		}
	};
	const mark = (element: Element) => {
		const marked = element.getAttribute(spotName);
		if (marked === null) return [];
		const deferred: StoragePaintSpot[] = [];
		for (const index of marked.split(' ')) {
			const spot = spots[+index];
			// A property such as a select's value takes only once the element's children are there.
			if (spot && spot[1] !== 1) deferred.push(spot);
			else if (spot) write(element, spot);
		}
		return deferred;
	};
	const seen = (node: Node) => {
		if (!node.isConnected) return;
		if (node.nodeType === 8) {
			const arm = arms.get((node as Comment).data);
			if (!arm) return;
			arms.delete(arm[0]);
			// An arm inside <svg> is parsed inside one, so its elements get that namespace.
			const template = document.createElement('template');
			const foreign = (node.parentNode as Element).namespaceURI === 'http://www.w3.org/2000/svg';
			template.innerHTML = foreign ? `<svg>${arm[2]}</svg>` : arm[2];
			const content = template.content;
			if (foreign) content.replaceChildren(...content.firstChild!.childNodes);
			for (const element of content.querySelectorAll(`[${CSS.escape(spotName)}]`)) {
				for (const spot of mark(element)) write(element, spot);
				element.removeAttribute(spotName);
			}
			const last = content.lastChild ?? node;
			node.parentNode!.insertBefore(content, node.nextSibling);
			open.push({ last, end: arm[1] });
			sweep();
			return;
		}
		if (node.nodeType !== 1) return;
		const element = node as Element;
		if (!container && element.hasAttribute(containerName)) {
			container = element;
			if (shown && shown[2] !== null) element.setAttribute(pathsName, shown[2]);
		}
		const type =
			element.localName === 'script' && element.parentNode === container ? element.getAttribute('type') : null;
		if (element.localName === 'script' && element.parentNode === container && element.hasAttribute(resumerName))
			(element as Element & Record<string, unknown>)[paintedName] = 1;
		if (type === stateType)
			late.push([
				element,
				() => {
					const state = JSON.parse(scripts.get(type) ?? element.textContent!);
					for (const cell of state.cells) {
						const key = keys.findIndex((entry) => entry[2] === cell.graphNodeId);
						if (key >= 0 && typeof cell.value?.root === 'string')
							cell.value.root = saved[key];
					}
					element.textContent = JSON.stringify(state);
				},
			]);
		else if (type !== null && scripts.has(type))
			late.push([element, () => void (element.textContent = scripts.get(type)!)]);
		if (!element.hasAttribute(spotName)) return;
		const deferred = mark(element);
		if (!deferred.length) return void element.removeAttribute(spotName);
		late.push([
			element,
			() => {
				for (const spot of deferred) write(element, spot);
				element.removeAttribute(spotName);
			},
		]);
	};
	const settle = (all: boolean) => {
		const at = all ? null : deepest();
		for (let index = 0; index < late.length;)
			if (all || !late[index]![0].contains(at)) {
				late[index]![1]();
				late.splice(index, 1);
			} else index++;
		sweep();
	};
	// A page this cannot fill in shows what it was served, never a spot left hidden.
	const stop = () => {
		observer.disconnect();
		open.length = late.length = 0;
		root.removeAttribute(paintingName);
	};
	const observer = new MutationObserver((records) => {
		try {
			for (const record of records) record.addedNodes.forEach(seen);
			settle(false);
			observer.takeRecords();
		} catch {
			stop();
		}
	});
	root.setAttribute(paintingName, '');
	observer.observe(root, { childList: true, subtree: true });
	document.addEventListener(
		'DOMContentLoaded',
		() => {
			try {
				for (const record of observer.takeRecords()) record.addedNodes.forEach(seen);
				settle(true);
			} finally {
				stop();
			}
		},
		{ once: true },
	);
}
