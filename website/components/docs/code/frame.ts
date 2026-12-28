// The page a <Code> block's result runs in, at /_code-frame.html. The docs page posts
// the compiled modules; this page links them to Blob URLs and renders the entry's
// default export into its body.
import { render, type RenderTarget } from '@markless/core';
import { PACK_RESIDENT } from '../../../../packages/web/src/fns/resident-load.ts';
import { adaptRuntimeModules, forgetSharedInstances, installRuntimeImport, runtimeImportCall, runtimeModuleUrl } from './frame-runtime.ts';
import { blockStyles, createLinker, moduleKey } from './link.ts';
import type { CodeDiagnostic, CompiledModule, FrameReply, FrameRequest, StoredValue } from './protocol.ts';

type FrameRoute = NonNullable<Extract<FrameRequest, { type: 'code:modules' }>['route']>;
import { restoreStoredValues, storedValues } from './stored-values.ts';

type Run = { load(specifier: string): Promise<unknown> };

const RUNS = '__marklessCodeRuns';
const runs = new Map<number, Run>();
// A run a newer one replaced may still be settling its async values; its loads wait forever instead of failing as the newer run's error.
const loadInRun = (id: number, specifier: string): Promise<unknown> => runs.get(id)?.load(specifier) ?? new Promise(() => {});
(globalThis as Record<string, unknown>)[RUNS] = { load: loadInRun };

const stage = document.querySelector<HTMLElement>('[data-code-frame]') ?? document.body;
let latest = 0;
let urls: string[] = [];
let mountedRun = -1;
type Mounted = { readonly runtime?: unknown };
let mounted: Mounted | undefined;
let stopPayload: (() => void) | undefined;

// A run left running keeps settling its async values and loads their code through a run already deleted.
function dispose(container: Mounted | undefined): void {
	(container?.runtime as { readonly dispose?: () => void } | undefined)?.dispose?.();
}

function reply(message: FrameReply): void {
	parent.postMessage(message, location.origin);
}

function blobUrl(code: string): string {
	const url = URL.createObjectURL(new Blob([code], { type: 'text/javascript' }));
	urls.push(url);
	return url;
}

// Runtime shims are shared by every run, so their URLs outlive the run that made them.
function runtimeUrl(code: string): string {
	return URL.createObjectURL(new Blob([code], { type: 'text/javascript' }));
}
installRuntimeImport(runtimeUrl);

// The compiler hands the relay the document and window records the code owns; the page forwards its own events of those types.
const RELAY: keyof typeof import('../../../../packages/web/src/fns/global-relay.ts') = 'marklessRelayGlobalEvents';
const relayed = new Set<string>();
adaptRuntimeModules((namespace) => {
	const relay = namespace[RELAY] as ((names: readonly string[]) => void) | undefined;
	if (!relay) return namespace;
	return {
		...namespace,
		[RELAY](names: readonly string[]) {
			relay(names);
			const fresh = names.filter((name) => !relayed.has(name));
			for (const name of fresh) relayed.add(name);
			if (fresh.length > 0) reply({ type: 'code:events', names: fresh });
		},
	};
});

// A load of code already run answers in the caller's own task, the contract a build's packed loads keep.
function resident(namespace: unknown): Promise<unknown> {
	const loading: Promise<unknown> & { [PACK_RESIDENT]?: () => unknown } = Promise.resolve(namespace);
	loading[PACK_RESIDENT] = () => namespace;
	return loading;
}

const IMAGE_PROPERTIES = ['background-image', 'mask-image', '-webkit-mask-image', 'border-image-source', 'list-style-image', 'content'];
const decoded = new Map<string, Promise<void>>();

function decode(url: string): Promise<void> {
	let done = decoded.get(url);
	if (!done) {
		const image = new Image();
		image.src = url;
		decoded.set(url, (done = image.decode().catch(() => {})));
	}
	return done;
}

// Resolves once the fonts and images `root` draws are loaded and decoded, so the result's first painted frame is whole.
async function drawable(root: HTMLElement): Promise<void> {
	documentHeight();
	const waits: Promise<unknown>[] = [document.fonts.ready];
	for (const element of [root, ...root.querySelectorAll('*')]) {
		if (element instanceof HTMLImageElement) waits.push(element.decode().catch(() => {}));
		for (const pseudo of [null, '::before', '::after']) {
			const style = getComputedStyle(element, pseudo);
			for (const property of IMAGE_PROPERTIES)
				for (const [, url] of style.getPropertyValue(property).matchAll(/url\("?([^")]+)"?\)/g)) waits.push(decode(url!));
		}
	}
	await Promise.all(waits);
}

const documentHeight = () => document.documentElement.getBoundingClientRect().height;

function runtimeError(error: unknown): CodeDiagnostic {
	const message = error instanceof Error ? `${error.name}: ${error.message}` : String(error);
	return { file: '', line: 0, column: 0, message };
}

async function run(
	id: number,
	entryId: string,
	modules: readonly CompiledModule[],
	pageStyles: readonly string[],
	inkStyle = '',
	restoreStorage: boolean,
	route?: FrameRoute,
	payload?: boolean,
): Promise<void> {
	latest = id;
	// Loaded before linking: it provides the router the block's pages import.
	const routed = route && (await import('./frame-router.ts'));
	const previousUrls = urls;
	urls = [];
	const linker = createLinker(modules, {
		url: blobUrl,
		runtime: (specifier) => runtimeModuleUrl(specifier, runtimeUrl),
		dynamicImport: (expression, specifier) =>
			runtimeImportCall(specifier) ?? `globalThis.${RUNS}.load(${id}, ${expression})`,
	});
	const evaluated = new Map<string, unknown>();
	// Vite 8.3 wraps import() in a non-async preload arrow, so its argument must not await.
	const evaluate = async (specifier: string) => {
		const moduleUrl = await linker.url(specifier);
		const namespace: unknown = await import(/* @vite-ignore */ moduleUrl);
		evaluated.set(moduleKey(specifier), namespace);
		return namespace;
	};
	runs.set(id, {
		load: (specifier) => {
			const key = moduleKey(specifier);
			return evaluated.has(key) ? resident(evaluated.get(key)) : evaluate(specifier);
		},
	});
	const mount = document.createElement('div');
	mount.dataset.codeMount = '';
	let container: Mounted;
	let storage: StoredValue[];
	try {
		storage = await storedValues(modules, async (payload) => {
			const payloadUrl = await linker.url(payload);
			return import(/* @vite-ignore */ payloadUrl);
		});
		if (restoreStorage) restoreStoredValues(storage);
		const entryUrl = await linker.url(entryId);
		const entry = (await import(/* @vite-ignore */ entryUrl)) as {
			default?: unknown;
		};
		// One that throws is left to throw where the component loads it.
		await Promise.all(
			modules.filter((module) => module.generated).map((module) => evaluate(module.id).catch(() => {})),
		);
		if (id !== latest) return;
		if (!entry.default)
			throw new Error(
				`${entryId} has no default export, so there is no component to show.`,
			);
		forgetSharedInstances();
		// render() types its target for the resume DOM too, so a real element needs the cast.
		container = routed
			? await routed.startRoutedRun({ modules, ...route!, load: (specifier) => loadInRun(id, specifier), mount })
			: await render(entry.default as Parameters<typeof render>[0], {
					target: mount as unknown as RenderTarget,
				});
	} catch (error) {
		if (id === latest)
			reply({ type: 'code:result', id, ok: false, diagnostics: [runtimeError(error)] });
		return;
	}
	if (id !== latest) return dispose(container);
	const page = document.createElement('style');
	page.textContent = pageStyles.join('\n');
	const style = document.createElement('style');
	style.textContent = blockStyles(modules) + inkStyle;
	dispose(mounted);
	stopPayload?.();
	stopPayload = undefined;
	mounted = container;
	stage.replaceChildren(page, style, mount);
	for (const old of runs.keys()) if (old < id) runs.delete(old);
	for (const url of previousUrls) URL.revokeObjectURL(url);
	mountedRun = id;
	await drawable(mount);
	if (mountedRun !== id) return;
	reply({ type: 'code:result', id, ok: true, diagnostics: [], storage, height: documentHeight() });
	if (payload && !routed) {
		// The CSR graph getter throws until something demands the runtime, and nothing can write before that.
		const graph = () => {
			try {
				return (container as { readonly graph?: { readonly read: (graphNodeId: string) => unknown } }).graph;
			} catch {
				return undefined;
			}
		};
		void import('./payload-frame.ts').then(async ({ watchPayload }) => {
			const stop = await watchPayload({ modules, entry: entryId, load: (specifier) => loadInRun(id, specifier), graph, root: mount, report: (cells) => reply({ type: 'code:payload', id, cells }) });
			if (mountedRun === id) stopPayload = stop;
			else stop();
		}, () => {});
	}
}

let siteDark = false;
const systemDark = matchMedia('(prefers-color-scheme: dark)');

// An image reads prefers-color-scheme from the system, so the ink drawings take a fixed palette when the site's theme differs.
function look(dark = siteDark, tokens: Readonly<Record<string, string>> = {}): void {
	siteDark = dark;
	const html = document.documentElement;
	html.classList.toggle('dark', dark);
	for (const [name, value] of Object.entries(tokens)) html.style.setProperty(name, value);
	if (dark === systemDark.matches) html.removeAttribute('data-ink');
	else html.setAttribute('data-ink', dark ? 'dark' : 'light');
}
systemDark.addEventListener('change', () => look());

type StarterPlace = Extract<FrameRequest, { type: 'code:look' }>['place'];

// The frame's viewport is whole pixels; laid out at the starter's exact width and offset, the result draws exactly over it.
function place(at: StarterPlace): void {
	stage.style.position = at ? 'relative' : '';
	stage.style.left = at ? `${at.left}px` : '';
	stage.style.top = at ? `${at.top}px` : '';
	stage.style.width = at ? `${at.width}px` : '';
}

window.addEventListener('message', (event: MessageEvent<FrameRequest>) => {
	if (event.origin !== location.origin || event.source !== parent) return;
	const message = event.data;
	if (message.type === 'code:modules') void run(message.id, message.entry, message.modules, message.pageStyles, message.inkStyle, message.restoreStorage, message.route, message.payload);
	else if (message.type === 'code:look') {
		look(message.dark, message.tokens);
		place(message.place);
	}
});

// A handler that throws after the result is up is still the reader's code failing.
const reportUncaught = (error: unknown) =>
	reply({ type: 'code:result', id: mountedRun, ok: false, diagnostics: [runtimeError(error)] });
window.addEventListener('error', (event) => reportUncaught(event.error ?? event.message));
window.addEventListener('unhandledrejection', (event) => reportUncaught(event.reason));

new ResizeObserver(() => reply({ type: 'code:height', height: documentHeight() })).observe(document.documentElement);

reply({ type: 'code:ready' });
