import { withoutTrailingSlash } from 'ufo';

interface EndpointMethodsNitro {
	readonly options: {
		readonly apiBaseURL?: string;
		readonly virtual: Record<string, string>;
		plugins: string[];
	};
}

const PLUGIN_ID = '#markless-router/endpoint-methods';

const METHODS = ['GET', 'HEAD', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS', 'CONNECT', 'TRACE'];

/**
 * Nitro routes an endpoint file to its one method and sends any other method to the page server, which answers 404.
 * At an address some endpoint answers, HEAD takes the GET endpoint, and another method no page answers gets 405
 * with the methods that do in `Allow`. Which endpoints exist is asked of Nitro's own route lookup.
 */
export function endpointMethodsModule() {
	return {
		name: 'markless-router:endpoint-methods',
		setup({ options }: EndpointMethodsNitro) {
			options.virtual[PLUGIN_ID] = endpointMethodsPluginSource(options.apiBaseURL ?? '/api');
			options.plugins.push(PLUGIN_ID);
		},
	};
}

function endpointMethodsPluginSource(apiBase: string): string {
	const base = withoutTrailingSlash(apiBase);
	return [
		`const base = ${JSON.stringify(base)};`,
		`const methods = ${JSON.stringify(METHODS)};`,
		"const under = (path) => path === base || path.startsWith(base + '/');",
		'export default function endpointMethods(nitroApp) {',
		'\tconst h3 = nitroApp.h3;',
		"\tconst find = h3?.['~findRoute'];",
		'\tif (typeof find !== "function") return;',
		'\tconst endpoint = (method, url) => {',
		// Once Nitro routes a websocket its lookup reads the request's headers; without any, this asks for no upgrade.
		'\t\tconst route = find({ req: { method, headers: new Headers() }, url, context: {} });',
		'\t\treturn route && under(route.data.route) ? route : undefined;',
		'\t};',
		"\th3['~findRoute'] = (event) => {",
		'\t\tconst found = find(event);',
		'\t\tif (!under(event.url.pathname) || (found && under(found.data.route))) return found;',
		"\t\tif (event.req.method === 'HEAD') {",
		"\t\t\tconst get = endpoint('GET', event.url);",
		'\t\t\tif (get) return get;',
		'\t\t}',
		"\t\tconst allowed = methods.filter((method) => endpoint(method, event.url) || (method === 'HEAD' && endpoint('GET', event.url)));",
		'\t\tif (allowed.length === 0) return found;',
		// A page in pages/api/ at this address still answers; only the page server's 404 becomes a 405.
		'\t\tconst handler = async (event) => {',
		'\t\t\tconst answer = found ? await found.data.handler(event) : undefined;',
		'\t\t\tif (answer !== undefined && !(answer instanceof Response && answer.status === 404)) return answer;',
		"\t\t\treturn new Response(null, { status: 405, headers: { allow: allowed.join(', ') } });",
		'\t\t};',
		'\t\treturn { params: found?.params ?? {}, data: { route: event.url.pathname, handler } };',
		'\t};',
		'}',
		'',
	].join('\n');
}
