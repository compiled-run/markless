import type { EndpointHttpContext } from '@markless/router';

export function apiContext(request: Request, params: Record<string, string> = {}): EndpointHttpContext {
	return { request, url: new URL(request.url), params, locals: {}, response: { headers: new Headers() } };
}
