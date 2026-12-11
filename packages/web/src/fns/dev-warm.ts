import type { ProtocolViewPayload } from '@markless/serializer/protocol';
import { decodeProtocolPayloadLists } from '@markless/serializer/record-templates';

// Dev only: what a container's first event imports is loaded while the page sits idle, and no handler runs.

/** The export through which a dev resume module loads its container's first-event code. */
export const MARKLESS_WARM_CONTAINER_EXPORT = 'warmContainer';
/** Answers with every module the named runtime entries can import, lazily imported ones included. */
export const MARKLESS_DEV_WARM_PATH = '/__markless/warm';

type ResumeModule = {
	readonly routeModule?: (root: ParentNode) => unknown;
	readonly [MARKLESS_WARM_CONTAINER_EXPORT]?: (root: ParentNode) => unknown;
};

/** `url` is absolute, so it keys the same module the inline resumer imports and both share one load. */
export async function marklessWarmResumeModule(url: string, root: ParentNode): Promise<void> {
	const entry = (await import(/* @vite-ignore */ url)) as ResumeModule;
	const resume = ((await entry.routeModule?.(root)) ?? entry) as ResumeModule;
	await resume[MARKLESS_WARM_CONTAINER_EXPORT]?.(root);
}

export async function marklessWarmContainer(
	root: ParentNode,
	loadSymbol: (symbolId: string) => unknown,
	runtimeEntries: ReadonlyArray<string>,
	loadRuntime: () => Promise<unknown>,
): Promise<void> {
	await Promise.allSettled([
		warmRuntime(runtimeEntries, loadRuntime),
		...viewSymbolIds(root).map(async (symbolId) => loadSymbol(symbolId)),
	]);
}

// The entries run nothing when imported; the modules they import only when called are fetched, not run.
async function warmRuntime(entries: ReadonlyArray<string>, loadRuntime: () => Promise<unknown>) {
	await loadRuntime();
	const query = entries.map((entry) => `entry=${encodeURIComponent(entry)}`).join('&');
	const base = import.meta.env?.BASE_URL ?? '/';
	const response = await fetch(`${base.replace(/\/$/, '')}${MARKLESS_DEV_WARM_PATH}?${query}`);
	if (!response.ok) return;
	for (const href of (await response.json()) as string[]) preloadModule(href);
}

function preloadModule(href: string): void {
	const link = document.createElement('link');
	link.rel = 'modulepreload';
	link.href = href;
	document.head.append(link);
}

// The production preload plan's roots: every event, behavior, DOM update and async read the page's view names.
function viewSymbolIds(root: ParentNode): string[] {
	const view = payloadView(root);
	if (!view) return [];
	const ids = [
		...view.events.flatMap((event) => event.symbolIds),
		...view.behaviors.map((behavior) => behavior.symbolId),
		...view.domUpdates.map((update) => update.symbolId),
		...view.asyncBoundaries.flatMap((boundary) =>
			boundary.asyncReads.map((read) => read.runnerSymbolId),
		),
	];
	return [...new Set(ids.filter((id): id is string => typeof id === 'string'))];
}

function payloadView(root: ParentNode): ProtocolViewPayload | undefined {
	const text = root.querySelector('script[type="markless/view"]')?.textContent;
	if (!text) return undefined;
	try {
		return decodeProtocolPayloadLists('markless/view', JSON.parse(text) as ProtocolViewPayload);
	} catch {
		return undefined;
	}
}
