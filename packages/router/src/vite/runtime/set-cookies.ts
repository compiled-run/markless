import { parseCookie, parseSetCookie } from 'cookie-es';

/** The Cookie header a browser sends to `to` once it has taken the cookies the answer from `page` sets. */
export function cookieHeaderAfter(
	sent: string | null,
	setCookies: readonly string[],
	page: URL,
	to: URL,
): string | null {
	if (setCookies.length === 0) return sent;
	const cookies = new Map(
		Object.entries(parseCookie(sent ?? '', { decode: (value) => value, allowMultiple: true })),
	);
	for (const line of setCookies) {
		const cookie = parseSetCookie(line, { decode: false });
		if (!cookie || !ofDomain(page.hostname, cookie.domain)) continue;
		if (!underPath(to.pathname, cookie.path ?? defaultPath(page.pathname))) continue;
		cookies.delete(cookie.name);
		if (!expired(cookie)) cookies.set(cookie.name, cookie.value);
	}
	const header = [...cookies].flatMap(([name, values]) => [values ?? []].flat().map((value) => `${name}=${value}`));
	return header.length > 0 ? header.join('; ') : null;
}

function ofDomain(host: string, domain: string | undefined): boolean {
	if (!domain) return true;
	const name = (domain.startsWith('.') ? domain.slice(1) : domain).toLowerCase();
	return host === name || host.endsWith(`.${name}`);
}

const defaultPath = (page: string) => page.slice(0, Math.max(1, page.lastIndexOf('/')));

function underPath(address: string, path: string): boolean {
	return (
		address === path ||
		(address.startsWith(path) && (path.endsWith('/') || address[path.length] === '/'))
	);
}

function expired(cookie: { readonly maxAge?: number; readonly expires?: Date }): boolean {
	return cookie.maxAge === undefined
		? cookie.expires !== undefined && cookie.expires.getTime() <= Date.now()
		: cookie.maxAge <= 0;
}
