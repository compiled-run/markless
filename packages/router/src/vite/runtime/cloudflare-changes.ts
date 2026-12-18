import { env } from 'cloudflare:workers';
import { useChangesTarget } from '../../changes.ts';
import { objectCoordinator } from './cloudflare-coordinators.ts';
import type { CoordinatorStub } from '../../coordinators.ts';
import { CHANGES_CLIENT_HEADER, CHANGES_VIEWER_PARAM } from './changes-coordinator.ts';

/**
 * A Worker's instances share no memory, so one changes coordinator object holds every page's changes connection: a
 * write here is relayed to it, and a page's connection is handed to it.
 */
export function changesOnCoordinator(changes: () => CoordinatorStub): void {
	useChangesTarget({
		holdsConnections: false,
		relay: (change) =>
			void changes()
				.call('change', change)
				.catch((error: unknown) => console.error(error)),
		connect: (request, connection) => {
			const url = new URL(request.url);
			url.search = `?${CHANGES_VIEWER_PARAM}=${encodeURIComponent(connection.viewer)}`;
			const client = connection.client ?? request.headers.get('cf-connecting-ip');
			return changes().fetch(
				new Request(url, {
					headers: client ? { [CHANGES_CLIENT_HEADER]: client } : {},
					signal: request.signal,
				}),
			);
		},
	});
}

/** On a Worker whose build declared the changes object, the page server relays to it; otherwise nothing changes. */
export function changesOnCoordinatorIfDeclared(binding: string): void {
	if ((env as Record<string, unknown>)[binding]) changesOnCoordinator(() => objectCoordinator(binding, 'app'));
}
