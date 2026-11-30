import { ssrContainerHtml, type SsrContainerParts } from '@markless/web/render-to-string';
import {
	CONTAINER_ATTRIBUTE,
	PROTOCOL_CONTAINER_START_COMMENT,
	PROTOCOL_LOCATOR_PATHS_ATTRIBUTE,
} from '@markless/web/fns/container-region';
import { servedLocatorPaths } from '../../../../web/src/locator-paths.ts';
import type { SerializedGraphPayload } from '../../../../serializer/src/value.ts';
import { deserializeGraphValue } from '../../../../serializer/src/value-decode.ts';
import { appSlot } from '../../app.ts';
import { isPageParts, PAGE_PARTS_HEADER, sharedValuesBody, type PageParts } from './page-parts.ts';

const APP_TIMEOUT_MS = 3_000;

export type JoinInput = {
	readonly page: SsrContainerParts;
	/** The page's route script, which goes ahead of every embedded app's. */
	readonly routeScript: string;
	readonly apps: Readonly<Record<string, string>>;
	readonly base: string;
	readonly version: string;
	readonly imports: Readonly<Record<string, string>>;
};

/** The page with each app it shows in place: what goes in its <head>, its container, and the import map every app resolves through. */
export async function joinApps(input: JoinInput): Promise<{ readonly html: string; readonly importMap: string }> {
	const shown = Object.entries(input.apps).filter(([name]) => input.page.html.includes(appSlot(name)));
	const body = sharedValuesBody(servedSharedValues(input.page.state));
	const joined = await Promise.all(
		shown.map(async ([name, url]) => [name, await appParts(name, url, body, input)] as const),
	);
	const scopes: Record<string, Readonly<Record<string, string>>> = {};
	for (const [name, parts] of joined) {
		if (!parts) continue;
		if (Object.hasOwn(scopes, parts.base)) throw baseTaken(name, input.apps[name]!, parts.base);
		scopes[parts.base] = parts.importMap.imports;
	}
	let markup = input.page.html;
	// Its own element around each app, so no element of this page is ever taken for the app's container.
	for (const [name, parts] of joined)
		markup = fillSlots(markup, appSlot(name), parts ? `<markless-app>${ssrContainerHtml(parts)}</markless-app>` : '');
	return {
		html:
			input.page.head +
			joined.map(([, parts]) => parts?.head ?? '').join('') +
			joinedContainerHtml(input.page, input.routeScript ? [input.routeScript] : [], markup),
		importMap: `<script type="importmap">${JSON.stringify({ imports: input.imports, scopes }).replaceAll('<', '\\u003c')}</script>`,
	};
}

/**
 * The page's container with its route and data scripts first, so a lookup from it finds its own before an
 * embedded app's; the page starts after them, and its paths count its own markup, as it was rendered.
 */
function joinedContainerHtml(page: SsrContainerParts, lead: ReadonlyArray<string>, markup: string): string {
	const paths = servedLocatorPaths([page.html, ...page.run].join(''), page.locators);
	const located = paths ? ` ${PROTOCOL_LOCATOR_PATHS_ATTRIBUTE}="${paths}"` : '';
	// The router renders no container id, so the joined container carries none either.
	return `<div ${CONTAINER_ATTRIBUTE}${located}>${[...lead, ...page.data].join('')}<!--${PROTOCOL_CONTAINER_START_COMMENT}-->${markup}${page.run.join('')}</div>`;
}

// The values of the page's shared() state that is not subtree-scoped, by graph node id, as this request rendered them.
function servedSharedValues(state: SsrContainerParts['state']): ReadonlyMap<string, unknown> {
	const ids = new Set(
		(state?.sharedDefinitions ?? []).flatMap((definition) =>
			definition.scope === 'subtree' ? [] : definition.graphNodeIds,
		),
	);
	return new Map(
		(state?.cells ?? []).flatMap((cell) =>
			ids.has(cell.graphNodeId)
				? [
						[
							cell.graphNodeId,
							cell.directValue !== undefined || cell.value === undefined
								? cell.directValue
								: deserializeGraphValue(cell.value as SerializedGraphPayload),
						] as const,
					]
				: [],
		),
	);
}

async function appParts(name: string, url: string, body: string, input: JoinInput): Promise<PageParts | undefined> {
	let answer: Response;
	try {
		answer = await fetch(url, {
			method: 'POST',
			headers: { [PAGE_PARTS_HEADER]: '1', 'content-type': 'application/json' },
			body,
			signal: AbortSignal.timeout(APP_TIMEOUT_MS),
		});
	} catch (error) {
		console.error(`Markless Router: app("${name}") at ${url} did not answer (${String((error as Error)?.message ?? error)}), so the page shows nothing in its place.`);
		return undefined;
	}
	let parts: PageParts;
	try {
		if (!answer.ok || !answer.headers.get('content-type')?.includes('application/json'))
			throw new Error(`it answered ${answer.status} without its page parts`);
		const answered: unknown = await answer.json();
		if (!isPageParts(answered)) throw new Error('its answer is not page parts');
		parts = answered;
	} catch (error) {
		console.error(`Markless Router: app("${name}") at ${url} did not answer with its page parts (${String((error as Error)?.message ?? error)}), so the page shows nothing in its place.`);
		return undefined;
	}
	if (parts.version !== input.version)
		throw named(
			'MarklessAppVersionMismatch',
			`app("${name}") at ${url} was built with Markless ${parts.version || 'of an unknown version'}, and this app with Markless ${input.version}. Apps on one page share state through one runtime protocol, so build both with the same version.`,
		);
	if (parts.base === input.base) throw baseTaken(name, url, parts.base);
	return parts;
}

function baseTaken(name: string, url: string, base: string): Error {
	return named(
		'MarklessAppBaseTaken',
		`app("${name}") at ${url} lives under the base ${base}, which another app on this page uses too. Give each app on a page its own base.`,
	);
}

// Named, not catalogued: a MARKLESS_ code ships in the docs' error data, which waits for the approved surface.
function named(name: string, message: string): Error {
	return Object.assign(new Error(message), { name });
}

// indexOf/slice: an embedded page routinely holds '$' sequences that replace() would read as patterns.
function fillSlots(markup: string, slot: string, html: string): string {
	let filled = '';
	let from = 0;
	for (let at = markup.indexOf(slot); at !== -1; at = markup.indexOf(slot, from)) {
		filled += markup.slice(from, at) + html;
		from = at + slot.length;
	}
	return filled + markup.slice(from);
}
