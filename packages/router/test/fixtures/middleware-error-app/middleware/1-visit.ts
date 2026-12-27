import type { MiddlewareHttpContext } from '@markless/router';

export default function visit(http: MiddlewareHttpContext) {
	http.response.headers.append('set-cookie', 'visit=1; Path=/');
}
