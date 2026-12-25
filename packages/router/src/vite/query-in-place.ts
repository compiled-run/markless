// Served only on a page the build found reads its query only in computed values and markup (must not reference anything outside its own body).
// Placed ahead of the link bridge, so a link (a GET submit and navigate() click one), or Back or Forward, that changes only the query of this page is taken here:
// the address and the page's url change in this task and nothing is fetched for the page.
export function updateQueryInPlace(
	d: Document,
	resumeEntry: string,
	followExport: string,
	containerAttribute: string,
	replaceAttribute: string,
	// Dispatched on the document once the page shows the new address, as after a swap; navigate() resolves on it.
	renderedEvent: string,
	prefetchAttribute: string,
): void {
	type Writer = (href: string) => unknown;
	// writer: absent until intent or a press, a promise while the page's runtime and code load, then the function a press calls in its own task.
	type Shown = {
		readonly script: Element;
		readonly root: Element;
		readonly path: string;
		writer?: Promise<Writer | undefined> | Writer;
	};
	const script = d.currentScript;
	const root = script?.closest(`[${containerAttribute}]`);
	if (!script || !root) return;
	const w = d.defaultView!;
	const host = d as Document & { __mQ?: Shown };
	const installed = host.__mQ;
	const sameLink = (anchor: HTMLAnchorElement, path: string) => {
		const url = new URL(anchor.href, d.baseURI);
		return url.origin === w.location.origin && url.pathname === path && !url.hash ? url : undefined;
	};
	const path = w.location.pathname;
	// This page's own query links never fetch the page ahead: a press updates it in place.
	const quiet = (node: Node) => {
		if (node.nodeType !== 1) return;
		for (const anchor of [node as Element, ...(node as Element).querySelectorAll('a[href]')])
			if (anchor.localName === 'a' && sameLink(anchor as HTMLAnchorElement, path))
				anchor.setAttribute(prefetchAttribute, 'none');
	};
	// One set of listeners per document: a page swapped in again only names itself as the page they serve.
	host.__mQ = { script, root, path };
	quiet(root);
	// Links that arrive later (a streamed arm, rows built in the browser) are quieted before the bridge's idle moment can see them.
	new w.MutationObserver((changes) => {
		for (const change of changes)
			for (const node of change.type === 'attributes' ? [change.target] : change.addedNodes) quiet(node);
	}).observe(root, { childList: true, subtree: true, attributeFilter: ['href'] });
	if (installed) return;
	const shown = () => {
		const page = host.__mQ!;
		return page.script.isConnected && w.location.pathname === page.path ? page : undefined;
	};
	// The first write, of the address shown, starts the page's runtime and loads the code its readers re-run with.
	const writerOf = (page: Shown) =>
		(page.writer ??= import(/* @vite-ignore */ resumeEntry)
			.then((entry: { routeModule: (root: Element) => Promise<unknown> | undefined }) => entry.routeModule(page.root))
			.then(async (module) => {
				const follow = (module as Record<string, (root: Element, href: string) => unknown> | undefined)?.[
					followExport
				];
				if (!follow) return undefined;
				await follow(page.root, w.location.href);
				const writer = (href: string) => follow(page.root, href);
				page.writer = writer;
				return writer;
			}));
	const write = (page: Shown, href: string) => {
		const writer = writerOf(page);
		return typeof writer === 'function'
			? Promise.resolve(writer(href))
			: writer.then((ready) => ready?.(href));
	};
	const follow = (page: Shown, href: string) => {
		// The navigation code may load later; it then starts from the address recorded here.
		((d as { __marklessFragmentNav?: { shown?: string } }).__marklessFragmentNav ??= {}).shown =
			w.location.pathname + w.location.search;
		void write(page, href).finally(() => d.dispatchEvent(new CustomEvent(renderedEvent)));
	};
	// A link on the page shown that changes only its query: the press stays here.
	const inPlace = (event: Event) => {
		const page = shown();
		const target = event.composedPath()[0] as Node;
		const anchor = (target.nodeType === 1 ? (target as Element) : target.parentElement)?.closest<HTMLAnchorElement>(
			'a[href]',
		);
		if (!page || !anchor || anchor.hasAttribute('download') || (anchor.target && anchor.target !== '_self'))
			return undefined;
		const url = sameLink(anchor, page.path);
		return !url || url.search === w.location.search ? undefined : { page, anchor, url };
	};
	// Intent starts the page's runtime and its code, so the press itself only writes the address.
	const warm = (event: Event) => {
		const link = inPlace(event);
		if (link) void writerOf(link.page);
	};
	for (const type of ['pointerover', 'pointerdown', 'touchstart', 'focusin'])
		w.addEventListener(type, warm, { capture: true, passive: true });
	w.addEventListener(
		'click',
		(event) => {
			const mouse = event as MouseEvent;
			if (mouse.defaultPrevented || mouse.button !== 0) return;
			if (mouse.metaKey || mouse.altKey || mouse.ctrlKey || mouse.shiftKey) return;
			const link = inPlace(event);
			if (!link) return;
			event.preventDefault();
			w.history[link.anchor.hasAttribute(replaceAttribute) ? 'replaceState' : 'pushState'](
				{ __marklessFragment: { id: Math.random().toString(36).slice(2), x: w.scrollX, y: w.scrollY } },
				'',
				link.url.href,
			);
			follow(link.page, link.url.href);
		},
		true,
	);
	w.addEventListener(
		'popstate',
		() => {
			const page = shown();
			// Back off the entry of a page still on its way changes nothing here.
			const at = (d as { __marklessFragmentNav?: { shown?: string } }).__marklessFragmentNav?.shown;
			if (page && at !== w.location.pathname + w.location.search) follow(page, w.location.href);
		},
		true,
	);
}
