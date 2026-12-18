import { openChanges, receiveChange, type RelayedChange } from '../../changes.ts';
import type { Coordinator } from '../../coordinators.ts';

/** The headers a Worker adds when it hands a page's changes connection to the object that holds them all. */
export const CHANGES_VIEWER_PARAM = 'viewer';
export const CHANGES_CLIENT_HEADER = 'x-markless-client';

/**
 * Where a host's instances do not share memory, one object holds every page's changes connection: a write in any
 * instance is relayed here, and this object signals every page. It keeps sockets and a version, nothing else.
 */
export default class ChangesCoordinator implements Coordinator {
	fetch(request: Request): Response {
		const url = new URL(request.url);
		const client = request.headers.get(CHANGES_CLIENT_HEADER);
		return openChanges({
			viewer: url.searchParams.get(CHANGES_VIEWER_PARAM) ?? '',
			...(client && { client }),
			signal: request.signal,
		});
	}

	change(change: RelayedChange): void {
		receiveChange(change);
	}
}
