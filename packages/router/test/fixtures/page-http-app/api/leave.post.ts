import type { EndpointHttpContext } from '@markless/router';

/** Redirects to `?to=`, read against the address this server was asked at. */
export default ({ request, url }: EndpointHttpContext) =>
	Response.redirect(new URL(url.searchParams.get('to')!, request.url), 303);
