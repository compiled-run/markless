import { defineHandler } from 'nitro';
import { runRequestFile, type RequestFileHandler } from './request-handler.ts';
import { carriesWakeSecret } from './wake-secret.ts';

/** The due route's default export, as the route Nitro runs: only the deploy target's own call reaches it; any other request finds nothing. */
export function dueRouteHandler(handler: RequestFileHandler) {
	return defineHandler((event) => {
		if (!carriesWakeSecret((event as { readonly req?: Request }).req))
			return new Response('Not found', {
				status: 404,
				headers: { 'content-type': 'text/plain; charset=utf-8' },
			});
		return runRequestFile(handler, event as never);
	});
}
