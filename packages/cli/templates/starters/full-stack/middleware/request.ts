import type { MiddlewareHttpContext } from '@markless/router';

export default function request(http: MiddlewareHttpContext) {
	http.response.headers.set('x-markless-router', '1');
}
