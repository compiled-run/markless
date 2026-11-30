import { serializeGraphValue, type SerializedGraphPayload } from '../../../../serializer/src/value.ts';
import { deserializeGraphValue } from '../../../../serializer/src/value-decode.ts';
import { assertProtocolStateCellPayload } from '../../../../serializer/src/protocol-validation.ts';

// A joining page's shared() values are small; a body past this is refused before it is decoded.
const SHARED_VALUES_LIMIT = 1 << 20;
import type { SsrContainerParts } from '@markless/web/render-to-string';

/** A POST carrying this header is answered with the page as parts, for a page that joins this app into its own. */
export const PAGE_PARTS_HEADER = 'x-markless-page-parts';

// Only a POST: no cache that keys on the URL alone ever answers it with the page's html.
export const isPagePartsRequest = (request: Request): boolean =>
	request.method === 'POST' && request.headers.has(PAGE_PARTS_HEADER);

/** A page of one app, as the parts another app's page needs to show it in place. */
export type PageParts = Omit<SsrContainerParts, 'state'> & {
	/** The Markless version the app was built with; apps on one page must share it. */
	readonly version: string;
	/** The URL prefix the app's files live under, which scopes its import map on the joined page. */
	readonly base: string;
	readonly importMap: { readonly imports: Readonly<Record<string, string>> };
};

const isStrings = (value: unknown): value is string[] =>
	Array.isArray(value) && value.every((item) => typeof item === 'string');

/** Whether an answer holds every part a joining page reads. */
export function isPageParts(value: unknown): value is PageParts {
	const parts = value as Partial<Record<keyof PageParts, unknown>> | null;
	const imports = (parts?.importMap as { imports?: unknown } | undefined)?.imports;
	return (
		!!parts &&
		(parts.containerId === undefined || typeof parts.containerId === 'string') &&
		typeof parts.version === 'string' &&
		typeof parts.base === 'string' &&
		typeof parts.head === 'string' &&
		typeof parts.html === 'string' &&
		isStrings(parts.data) &&
		isStrings(parts.run) &&
		Array.isArray(parts.locators) &&
		parts.locators.every(
			(locator: unknown) =>
				!!locator &&
				typeof (locator as { index?: unknown }).index === 'number' &&
				Number.isInteger((locator as { index: number }).index) &&
				(locator as { index: number }).index >= 0,
		) &&
		!!imports &&
		typeof imports === 'object' &&
		Object.values(imports).every((url) => typeof url === 'string')
	);
}

export function pagePartsResponse(parts: PageParts, init: ResponseInit): Response {
	const headers = new Headers(init.headers);
	headers.set('content-type', 'application/json;charset=utf-8');
	headers.set('cache-control', 'no-store');
	return new Response(JSON.stringify(parts), { ...init, headers });
}

type SharedValuesBody = { readonly shared: ReadonlyArray<readonly [string, SerializedGraphPayload]> };

/** The joining page's shared() values, as the request body an embedded app renders from. */
export function sharedValuesBody(values: ReadonlyMap<string, unknown>): string {
	const shared = [...values].flatMap(([id, value]) => {
		const encoded = serializeGraphValue(value);
		return encoded.ok ? [[id, encoded.payload] as const] : [];
	});
	return JSON.stringify({ shared } satisfies SharedValuesBody);
}

/** The values a joining page sent, checked as served state cells are before any is decoded. */
export async function sharedValuesOf(request: Request): Promise<ReadonlyMap<string, unknown> | undefined> {
	const text = await boundedText(request);
	if (!text) return undefined;
	const { shared } = JSON.parse(text) as { readonly shared?: unknown };
	if (!Array.isArray(shared)) throw new Error('Markless Router refused a page-parts request: its body names no shared() values.');
	const cells = shared.map((entry: unknown, index) => {
		const [graphNodeId, value] = Array.isArray(entry) ? entry : [];
		const cell = { graphNodeId, name: '', valueKind: 'unknown', value };
		assertProtocolStateCellPayload(cell, `page-parts shared[${index}]`);
		return cell;
	});
	return new Map(cells.map((cell) => [cell.graphNodeId, deserializeGraphValue(cell.value!)]));
}

// Read as it arrives and dropped the moment it passes the limit, so an oversized body is never held whole.
async function boundedText(request: Request): Promise<string> {
	if (!request.body) return '';
	const reader = request.body.getReader();
	const chunks: Uint8Array[] = [];
	let size = 0;
	for (let read = await reader.read(); !read.done; read = await reader.read()) {
		size += read.value.byteLength;
		if (size > SHARED_VALUES_LIMIT) {
			await reader.cancel();
			throw new Error(`Markless Router refused a page-parts request: its shared() values exceed ${SHARED_VALUES_LIMIT} bytes.`);
		}
		chunks.push(read.value);
	}
	const bytes = new Uint8Array(size);
	let at = 0;
	for (const chunk of chunks) {
		bytes.set(chunk, at);
		at += chunk.byteLength;
	}
	return new TextDecoder().decode(bytes);
}
