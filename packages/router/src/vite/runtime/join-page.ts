import {
	ssrContainerHtml,
	ssrJoinedContainerHtml,
	type SsrContainerParts,
} from '@markless/web/render-to-string';
import { appSlot } from '../../app.ts';
import { PAGE_PARTS_HEADER, sharedValuesBody, type PageParts } from './page-parts.ts';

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
	const body = sharedValuesBody(input.page.sharedValues());
	const joined = await Promise.all(
		shown.map(async ([name, url]) => [name, await appParts(name, url, body, input)] as const),
	);
	let markup = input.page.html;
	for (const [name, parts] of joined) markup = fillSlots(markup, appSlot(name), parts ? ssrContainerHtml(parts) : '');
	const scopes: Record<string, Readonly<Record<string, string>>> = {};
	for (const [, parts] of joined) if (parts) scopes[parts.base] = parts.importMap.imports;
	return {
		html:
			input.page.head +
			joined.map(([, parts]) => parts?.head ?? '').join('') +
			ssrJoinedContainerHtml(input.page, input.routeScript ? [input.routeScript] : [], markup),
		importMap: `<script type="importmap">${JSON.stringify({ imports: input.imports, scopes }).replaceAll('<', '\\u003c')}</script>`,
	};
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
		console.error(`MARKLESS_APP_UNREACHABLE: app("${name}") at ${url} did not answer (${String((error as Error)?.message ?? error)}), so the page shows nothing in its place.`);
		return undefined;
	}
	if (!answer.ok || !answer.headers.get('content-type')?.includes('application/json')) {
		console.error(`MARKLESS_APP_UNREACHABLE: app("${name}") at ${url} answered ${answer.status} without its page parts, so the page shows nothing in its place.`);
		return undefined;
	}
	const parts = (await answer.json()) as PageParts;
	if (parts.version !== input.version)
		throw Object.assign(
			new Error(
				`MARKLESS_APP_VERSION_MISMATCH: app("${name}") at ${url} was built with Markless ${parts.version || 'of an unknown version'}, and this app with Markless ${input.version}. Apps on one page share state through one runtime protocol, so build both with the same version.`,
			),
			{ code: 'MARKLESS_APP_VERSION_MISMATCH' },
		);
	if (parts.base === input.base)
		throw Object.assign(
			new Error(
				`MARKLESS_APP_BASE_TAKEN: app("${name}") at ${url} lives under the base ${parts.base}, which this app uses too. Give each app on a page its own base.`,
			),
			{ code: 'MARKLESS_APP_BASE_TAKEN' },
		);
	return parts;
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
