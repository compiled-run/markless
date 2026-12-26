import type { MiddlewareHttpContext } from '@markless/router';

export default function stamp({ response }: MiddlewareHttpContext) {
	response.headers.set('x-stamp', 'middleware');
}
