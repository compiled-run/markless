import type { HttpContext } from '@markless/router';

/** The `http` a routed block's starter page gets: the locals its middleware stored for a first visit when the docs were built. */
export function starterHttp(locals: object, href: string): HttpContext<never> {
	const url = new URL(href);
	return { locals: locals as never, request: new Request(url), response: { headers: new Headers() }, url };
}
