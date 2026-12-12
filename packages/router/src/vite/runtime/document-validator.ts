// A rendered document carries a validator, so a returning visitor whose copy is unchanged downloads nothing.

/** Kept, but asked about before every use: a changed page is never shown from an old copy. No `public`: a page may differ per visitor. */
export const DOCUMENT_REVALIDATE = 'max-age=0, must-revalidate';

/** Answers with the document, or with 304 when the request already holds these exact bytes. */
export async function documentResponse(
	request: Request,
	body: string,
	init: ResponseInit & { readonly headers: Headers },
): Promise<Response> {
	const { headers } = init;
	if (
		init.status !== 200 ||
		headers.has('etag') ||
		/\bno-store\b/i.test(headers.get('cache-control') ?? '')
	)
		return new Response(body, init);
	const etag = await weakEtag(body);
	headers.set('etag', etag);
	if (!headers.has('cache-control')) headers.set('cache-control', DOCUMENT_REVALIDATE);
	if (!holds(request.headers.get('if-none-match'), etag)) return new Response(body, init);
	return new Response(null, { status: 304, headers });
}

// Weak: the server compresses the same document differently per request, and a weak tag still matches each encoding.
async function weakEtag(body: string): Promise<string> {
	const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(body));
	const bytes = new Uint8Array(digest, 0, 16);
	return `W/"${btoa(String.fromCharCode(...bytes)).replace(/=+$/, '')}"`;
}

export function holds(ifNoneMatch: string | null, etag: string): boolean {
	if (!ifNoneMatch) return false;
	const opaque = (tag: string) => tag.trim().replace(/^W\//, '');
	return ifNoneMatch.split(',').some((tag) => tag.trim() === '*' || opaque(tag) === opaque(etag));
}
