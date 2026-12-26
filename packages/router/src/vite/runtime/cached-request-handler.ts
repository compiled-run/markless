import { defineCachedHandler } from 'nitro/cache';
import { __marklessSetAsideStream, __marklessTakeSetAsideStream } from '../../index.ts';
import { endpointHandler, runRequestFile, type RequestFileHandler } from './request-handler.ts';

/** A cached api/ file's default export, as the route Nitro runs; the cross-site check wraps the cache, so a stored answer never skips it. */
export function cachedEndpointHandler(
	handler: RequestFileHandler,
	cache: Parameters<typeof defineCachedHandler>[1],
) {
	const cached = defineCachedHandler(
		(event) => __marklessSetAsideStream(event, runRequestFile(handler, event)),
		cache,
	);
	return endpointHandler(handler, async (event) =>
		__marklessTakeSetAsideStream(event, await cached(event as never), () =>
			runRequestFile(handler, event),
		),
	);
}
