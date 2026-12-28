// A routed block's result: the frame holds an address, and the router's own file rules pick the
// pages/ file that shows it or the api/ file that answers a request. Loaded only by blocks with such files.
import { render, type RenderTarget } from '@markless/core';
import * as router from '@markless/router';
import { MARKLESS_ROUTER_RENDERED_EVENT, routePageProps } from '@markless/router';
import { name as routerPackage } from '../../../../packages/router/package.json' with { type: 'json' };
import addressArt from './address-bar.art.css?inline';
import addressBar from './address-bar.css?inline';
import { forgetSharedInstances, provideRuntimeModule, sharedInstances } from './frame-runtime.ts';
import type { CompiledModule } from './protocol.ts';
import {
	answerRequest,
	createCookieJar,
	here,
	isApiAddress,
	keepResponseCookies,
	notFound,
	requestFiles,
	responseText,
	visit as visitAddress,
	type LoadFile,
	type RequestFiles,
} from './routed-requests.ts';

// The frame's own copy, so navigate() in the block and the frame share one router.
provideRuntimeModule(routerPackage, router as Record<string, unknown>);

type Shown = {
	readonly runtime?: {
		readonly dispose?: () => void;
		readonly start?: () => Promise<void>;
		readonly whenAsyncBoundariesSettled?: () => Promise<void>;
	};
};

type Site = {
	readonly files: RequestFiles;
	readonly codeDir: string;
	readonly load: (id: string) => Promise<unknown>;
	readonly loadFile: LoadFile;
	/** The shown page's own element; each page renders into a new one, swapped in once it shows the live values. */
	host: HTMLElement;
	readonly input: HTMLInputElement;
	/** Marks the part of each new address that changed. */
	readonly mark: (address: string) => void;
	shown?: Shown;
	visit: number;
};

let site: Site | undefined;
/** The frame's address, kept across runs so an edit re-renders the page the reader is on. */
let address: string | undefined;
/** The frame's cookies, kept across runs as a browser keeps them across reloads. */
const jar = createCookieJar();
keepResponseCookies(globalThis);
// The frame's document lives on the docs site's origin, so its cookies stay in the jar and never reach the site.
Object.defineProperty(document, 'cookie', {
	configurable: true,
	get: () => jar.script(),
	set: (line: string) => {
		jar.store([String(line)], true);
	},
});

/** Shows the run's page for the frame's address under an address bar in `mount`. */
export async function startRoutedRun(input: {
	readonly modules: readonly CompiledModule[];
	readonly codeDir: string;
	readonly address: string;
	readonly load: (id: string) => Promise<unknown>;
	readonly mount: HTMLElement;
}): Promise<Shown> {
	const files = input.modules
		.filter((module) => module.kind === 'script' && module.id.startsWith(input.codeDir))
		.map((module) => module.id.slice(input.codeDir.length));
	const routes = requestFiles(files);

	const style = document.createElement('style');
	style.textContent = addressBar + addressArt;
	const bar = document.createElement('form');
	bar.className = 'code-address';
	const field = document.createElement('input');
	field.setAttribute('aria-label', 'Address');
	field.name = 'address';
	field.autocomplete = 'off';
	field.spellcheck = false;
	const changed = Object.assign(document.createElement('span'), { className: 'code-address-mark' });
	changed.setAttribute('aria-hidden', 'true');
	const path = Object.assign(document.createElement('span'), { className: 'code-address-path' });
	path.append(field, changed);
	const label = Object.assign(document.createElement('label'), { className: 'code-address-bar' });
	label.append(path);
	bar.append(label);
	field.addEventListener('input', () => (changed.hidden = true));
	// A long address shows from its start, cut with an ellipsis, whenever the reader is not typing in it.
	field.addEventListener('blur', () => (field.scrollLeft = 0));
	const host = pageHost();
	const routed = document.createElement('div');
	routed.className = 'code-routed';
	routed.append(style, bar, host);
	input.mount.replaceChildren(routed);

	const run: Site = {
		files: routes,
		codeDir: input.codeDir,
		load: input.load,
		loadFile: (file) => input.load(`${input.codeDir}${file}`),
		host,
		input: field,
		mark: markChange(changed),
		visit: 0,
	};
	bar.addEventListener('submit', (event) => {
		event.preventDefault();
		void go(new URL(field.value.trim() || '/', location.origin), run, true);
	});
	const before = site;
	site = run;
	address ??= input.address;
	await go(new URL(address, location.origin), run, false, true);
	return {
		runtime: {
			dispose() {
				// A run a newer one replaced before it showed hands the frame back to the one still shown.
				if (site === run) site = before;
				run.visit++;
				run.shown?.runtime?.dispose?.();
			},
		},
	};
}

/**
 * Moves the frame to `url` through the block's middleware: the page the router picks for it, or what answered instead.
 * `load` is a browser loading a new document for a typed address, which starts shared() values again;
 * a link or navigate() moves in place and keeps them. A run's `first` page shows once its data has arrived, as the build rendered it.
 */
async function go(url: URL, run: Site | undefined = site, load = false, first = false): Promise<void> {
	if (!run) return;
	const visit = ++run.visit;
	if (load) forgetSharedInstances();
	const shows = await visitAddress(run.files, run.loadFile, url, jar);
	if (shows.kind === 'answer') {
		if (visit === run.visit) await showResponse(run, shows.url, shows.response);
		return;
	}
	const { file, http } = shows;
	const module = (await run.load(`${run.codeDir}${file}`)) as { readonly default?: unknown };
	const props = routePageProps({ file, params: shows.params, status: shows.status, url: shows.url.href });
	// Hidden from the serializer, as the server keeps http out of the props it sends the browser.
	Object.defineProperty(props, 'http', { value: http });
	const artifact = module.default;
	if (!artifact) throw new Error(`${file} has no default export, so there is no page to show.`);
	// A page with props compiles to render data the router hands its props with; one without renders as is.
	const page = typeof artifact === 'object' && 'renderData' in artifact ? { ...artifact, props } : artifact;
	const host = pageHost();
	const shown = (await render(page as Parameters<typeof render>[0], {
		target: host as unknown as RenderTarget,
	})) as Shown;
	// As the router binds the next page before its swap: a page that reads a live shared() value never shows its starting value.
	if (visit === run.visit && holdsLiveShared()) await shown.runtime?.start?.();
	if (first && visit === run.visit) await shown.runtime?.whenAsyncBoundariesSettled?.();
	if (visit !== run.visit) return shown.runtime?.dispose?.();
	jar.store(http.response.headers.getSetCookie());
	settle(run, shows.url, shown, host);
}

/** Shows each new address in `changed` with the part that differs from the last one marked for a moment. */
function markChange(changed: HTMLElement): (next: string) => void {
	let last: string | undefined;
	return (next) => {
		let same = 0;
		while (last !== undefined && same < last.length && same < next.length && last[same] === next[same]) same++;
		const from = last === undefined || last === next ? next.length : next.lastIndexOf('/', same - 1) + 1;
		last = next;
		const fresh = Object.assign(document.createElement('mark'), { textContent: next.slice(from) });
		changed.replaceChildren(next.slice(0, from), fresh);
		changed.hidden = false;
		if (from < next.length)
			fresh.animate([{ opacity: 1 }, { opacity: 1, offset: 0.45 }, { opacity: 0 }], { duration: 2400, easing: 'ease-in', fill: 'forwards' });
	};
}

const pageHost = () => Object.assign(document.createElement('div'), { className: 'code-routed-page' });

function holdsLiveShared(): boolean {
	return Object.values(sharedInstances()?.instances ?? {}).some((instance) => instance.shape !== '');
}

function settle(run: Site, url: URL, shown: Shown | undefined, host: HTMLElement): void {
	run.host.replaceWith(host);
	run.host = host;
	run.shown?.runtime?.dispose?.();
	run.shown = shown;
	address = here(url);
	run.input.value = address;
	run.input.scrollLeft = 0;
	run.mark(address);
	document.dispatchEvent(new CustomEvent(MARKLESS_ROUTER_RENDERED_EVENT));
}

// What a browser shows for a document an endpoint answered: its status and its body as text.
async function showResponse(run: Site, url: URL, response: Response): Promise<void> {
	const view = document.createElement('pre');
	view.className = 'code-response';
	view.textContent = await responseText(response);
	const host = pageHost();
	host.append(view);
	settle(run, url, undefined, host);
}

/** The answer to a request for this frame's address, or undefined for a request the playground does not own. */
async function answer(request: Request, run: Site | undefined = site): Promise<Response | undefined> {
	const url = new URL(request.url);
	if (!run || url.origin !== location.origin || !isApiAddress(url.pathname)) return undefined;
	return answerRequest(run.files, run.loadFile, request, jar);
}

const textPairs = (data: FormData) =>
	[...data].map(([name, value]): [string, string] => [name, typeof value === 'string' ? value : value.name]);

// The body a browser sends a form with for its enctype.
function formBody(data: FormData, enctype: string): FormData | URLSearchParams | string {
	if (enctype === 'multipart/form-data') return data;
	if (enctype === 'text/plain') return textPairs(data).map(([name, value]) => `${name}=${value}\r\n`).join('');
	return new URLSearchParams(textPairs(data));
}

const network = globalThis.fetch.bind(globalThis);
globalThis.fetch = async (input: RequestInfo | URL, init?: RequestInit) => {
	const request = new Request(input, init);
	return (await answer(request)) ?? network(request);
};

// A link, navigate() or a redirect followed in place moves the frame, never the docs page.
addEventListener(
	'click',
	(event) => {
		if (!site || event.defaultPrevented || event.button !== 0) return;
		if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
		const anchor = (event.target as Element | null)?.closest?.('a[href]');
		if (!(anchor instanceof HTMLAnchorElement) || anchor.hasAttribute('download')) return;
		if ((anchor.target && anchor.target !== '_self') || anchor.getAttribute('href')!.startsWith('#')) return;
		const url = new URL(anchor.href);
		if (url.origin !== location.origin) return;
		event.preventDefault();
		void go(url);
	},
	true,
);

// Joined during the submit's dispatch, so it runs after the runtime's own late listener that may send the form in place.
document.addEventListener('submit', (event) => {
	const last = (seen: Event) => {
		if (seen !== event) return;
		removeEventListener('submit', last);
		loadAnswer(event as SubmitEvent);
	};
	addEventListener('submit', last);
	setTimeout(() => removeEventListener('submit', last));
});

// A form the page did not send in place loads its answer the way a browser would, inside the frame.
function loadAnswer(event: SubmitEvent): void {
	const run = site;
	if (!run || event.defaultPrevented) return;
	const form = event.target as HTMLFormElement;
	const by = event.submitter;
	const method = (by?.getAttribute('formmethod') ?? form.getAttribute('method') ?? 'get').toLowerCase();
	if (method === 'dialog') return;
	const action = new URL(by?.getAttribute('formaction') ?? form.getAttribute('action') ?? address ?? '/', location.origin);
	if (action.origin !== location.origin) return;
	event.preventDefault();
	// Its answer replaces the document, as in a browser.
	forgetSharedInstances();
	const data = new FormData(form, by);
	if (method !== 'post') {
		action.search = new URLSearchParams(textPairs(data)).toString();
		void go(action, run);
		return;
	}
	const enctype = (by?.getAttribute('formenctype') ?? form.getAttribute('enctype') ?? '').toLowerCase();
	const request = new Request(action, { method: 'POST', body: formBody(data, enctype) });
	void (async () => {
		const response = (await answer(request, run)) ?? notFound(action, 'POST');
		const redirect = response.headers.get('location');
		if (redirect !== null && response.status >= 300 && response.status < 400) await go(new URL(redirect, action), run);
		else await showResponse(run, action, response);
	})();
}
