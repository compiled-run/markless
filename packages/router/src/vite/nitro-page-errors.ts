import { PAGE_VALUES_PATH_PREFIX } from '@markless/web/fns/page-values-protocol';
import { runtimeDir } from 'nitro/meta';
import { join } from 'pathe';
import { joinURL } from 'ufo';
import { FAILED_REQUEST_SYMBOL } from './runtime/failed-request.ts';

const DEV_ERROR_MODULE = join(runtimeDir, 'internal/error/dev');
const HANDLER_ID = '#markless-router/page-errors';
const PAGE_ROUTE_MODULE = join(runtimeDir, 'internal/routes/ssr-renderer');

interface PageErrorsNitro {
	readonly options: {
		readonly virtual: Record<string, string>;
		readonly baseURL?: string;
		errorHandler: string[];
	};
}

// Middleware runs outside the page server, so an error it throws would answer with Nitro's JSON instead of the app's error page.
export function pageErrorsModule(isBuild: boolean) {
	return {
		name: 'markless-router:page-errors',
		setup({ options }: PageErrorsNitro) {
			options.virtual[HANDLER_ID] = isBuild ? pageErrorsSource(options.baseURL) : devEndpointErrorsSource(options.baseURL);
			// Nitro's own handler is last and answers everything; the app's come first.
			options.errorHandler.splice(-1, 0, HANDLER_ID);
		},
	};
}

// Nitro's dev answer for an endpoint that threw has a message of Nitro's own, "HTTPError", which a form's @catch would show and a build never sends.
function devEndpointErrorsSource(baseURL = '/'): string {
	const endpoints = joinURL(baseURL, '/api');
	return `export default async (error, event) => {
	const { pathname } = event.url;
	if (!error.unhandled || (pathname !== ${JSON.stringify(endpoints)} && !pathname.startsWith(${JSON.stringify(`${endpoints}/`)}))) return;
	const { defaultHandler } = await import(${JSON.stringify(DEV_ERROR_MODULE)});
	const answer = await defaultHandler(error, event);
	if (typeof answer.body === 'string') return new Response(answer.body, answer);
	const { message, ...body } = answer.body;
	return new Response(JSON.stringify(body, null, 2), answer);
};
`;
}

// An error thrown with a status of its own (an HTTPError), an endpoint's and a page's asked-for values keep Nitro's answer.
function pageErrorsSource(baseURL = '/'): string {
	const endpoints = joinURL(baseURL, '/api');
	return `export default async (error, event) => {
	if (!error.unhandled || event.context.matchedRoute?.route !== '/**') return;
	const page = event.url.pathname;
	if (page === ${JSON.stringify(endpoints)} || page.startsWith(${JSON.stringify(`${endpoints}/`)})) return;
	if (new URL(event.req.url).pathname.startsWith(${JSON.stringify(`${joinURL(baseURL, PAGE_VALUES_PATH_PREFIX)}/`)})) return;
	event.req[Symbol.for(${JSON.stringify(FAILED_REQUEST_SYMBOL)})] = true;
	// As Nitro's own route does: a static import would pull the page server out of its chunk.
	const { default: answer } = await import(${JSON.stringify(PAGE_ROUTE_MODULE)});
	return answer(event);
};
`;
}
