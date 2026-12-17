import type { Plugin } from 'vite';
import type { CoordinatorContribution } from './coordinators.ts';
import { COORDINATORS_ID } from './coordinators.ts';
import { requestFileRoute } from '../request-files.ts';
import type { RequestFileParseResult } from '../request-files.ts';
import { requestFileId } from './request-file-exports.ts';

/** The coordinator that calls the due route; one per app, on every target. */
export const DUE_COORDINATOR = 'due';

const DUE_WAKER_ID = 'virtual:markless-router/due-waker';
const RESOLVED_DUE_WAKER_ID = `\0${DUE_WAKER_ID}`;
/** The Nitro plugin that asks the due coordinator again after each write a server process or isolate runs. */
export const DUE_REARM_ID = 'virtual:markless-router/due-rearm';
const RESOLVED_DUE_REARM_ID = `\0${DUE_REARM_ID}`;

const RUNTIME = '@markless/router/vite/runtime/due-route';

/** The coordinator the router contributes for an app that names a due route. */
export function dueCoordinator(): CoordinatorContribution {
	return { name: DUE_COORDINATOR, module: DUE_WAKER_ID };
}

/** Whether a parsed request file is the due route: the POST api/ file at the configured path, with no params. */
export function isDueRouteFile(
	request: RequestFileParseResult,
	dueRoute: string | undefined,
): boolean {
	return (
		dueRoute !== undefined &&
		request.kind === 'api' &&
		request.method === 'post' &&
		request.route.params.length === 0 &&
		request.route.pathname === dueRoute
	);
}

/** The build error when `dueRoute` names no POST api/ file, or undefined when one answers it. */
export function missingDueRouteMessage(
	dueRoute: string,
	root: string,
	handlerFiles: readonly string[],
): string | undefined {
	for (const file of handlerFiles) {
		const fileId = requestFileId(root, file);
		if (!fileId) continue;
		const route = requestFileRoute(fileId);
		if (
			route.kind !== 'api' ||
			route.route.pathname !== dueRoute ||
			route.route.params.length > 0
		)
			continue;
		if (route.method === 'post') return undefined;
		return `Markless Router: dueRoute is ${dueRoute}, and ${fileId} answers ${route.method === 'all' ? 'every method' : route.method.toUpperCase()}. The due route is a POST route: name it ${fileId.replace(/(?:\.[a-z]+)?\.ts$/, '.post.ts')}.`;
	}
	return `Markless Router: dueRoute is ${dueRoute}, and no api/ file answers POST ${dueRoute}. Add api${dueRoute.slice('/api'.length)}.post.ts, or remove dueRoute.`;
}

interface DueRouteNitro {
	readonly options: { plugins: string[] };
}

/** Adds the rearm plugin to the server, for an app that names a due route; an app that names none gets nothing. */
export function dueRouteNitroModule(dueRoute: string | undefined) {
	return {
		name: 'markless-router:due-route',
		setup(nitro: DueRouteNitro) {
			if (dueRoute !== undefined && !nitro.options.plugins.includes(DUE_REARM_ID))
				nitro.options.plugins.push(DUE_REARM_ID);
		},
	};
}

export function dueRoutePlugin(
	dueRoute: string,
	scanned: () => { readonly root: string; readonly files: readonly string[] } | undefined,
): Plugin {
	return {
		name: 'markless-router:due-route',
		buildStart() {
			if (this.environment.name !== 'nitro') return;
			const found = scanned();
			if (!found) return;
			const message = missingDueRouteMessage(dueRoute, found.root, found.files);
			if (message) this.error(message);
		},
		resolveId(source) {
			if (source === DUE_WAKER_ID) return RESOLVED_DUE_WAKER_ID;
			if (source === DUE_REARM_ID) return RESOLVED_DUE_REARM_ID;
		},
		load(id) {
			if (id === RESOLVED_DUE_WAKER_ID)
				return `import { dueWaker } from ${JSON.stringify(RUNTIME)};\nexport default dueWaker(${JSON.stringify(dueRoute)});\n`;
			if (id === RESOLVED_DUE_REARM_ID)
				return [
					`import { coordinator } from ${JSON.stringify(COORDINATORS_ID)};`,
					`import { rearmOnWrites } from ${JSON.stringify(RUNTIME)};`,
					`export default function marklessDueRoute(nitroApp) {`,
					`\trearmOnWrites(nitroApp, () => coordinator(${JSON.stringify(DUE_COORDINATOR)}));`,
					`}`,
					'',
				].join('\n');
		},
	};
}

/** The `dueRoute` option, checked: an absolute /api/ path with no query. */
export function checkedDueRoute(dueRoute: string | undefined): string | undefined {
	if (dueRoute === undefined) return undefined;
	if (!/^\/api\/[^?#]*[^/?#]$/.test(dueRoute))
		throw new Error(
			`Markless Router: dueRoute must be the path of a POST api/ route, such as "/api/due"; got ${JSON.stringify(dueRoute)}.`,
		);
	return dueRoute;
}
