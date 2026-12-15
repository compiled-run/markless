import type { EndpointHttpContext } from '@markless/router';

export function apiContext<Params extends object>(
	request: Request,
	params: Params,
): EndpointHttpContext<Params> {
	return {
		request,
		url: new URL(request.url),
		params,
		locals: {},
		response: { headers: new Headers() },
	};
}
