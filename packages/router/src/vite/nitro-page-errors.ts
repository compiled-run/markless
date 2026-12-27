import { PAGE_VALUES_PATH_PREFIX } from '@markless/web/fns/page-values-protocol';
import { runtimeDir } from 'nitro/meta';
import { join } from 'pathe';
import { FAILED_REQUEST_SYMBOL } from './runtime/failed-request.ts';

const HANDLER_ID = '#markless-router/page-errors';
const PAGE_ROUTE_MODULE = join(runtimeDir, 'internal/routes/ssr-renderer');

interface PageErrorsNitro {
	readonly options: {
		readonly virtual: Record<string, string>;
		errorHandler: string[];
	};
}

// Middleware runs outside the page server, so an error it throws would answer with Nitro's JSON instead of the app's error page.
export function pageErrorsModule() {
	return {
		name: 'markless-router:page-errors',
		setup({ options }: PageErrorsNitro) {
			options.virtual[HANDLER_ID] = pageErrorsSource();
			// Nitro's own handler is last and answers everything; the app's come first.
			options.errorHandler.splice(-1, 0, HANDLER_ID);
		},
	};
}

// An error thrown with a status of its own (an HTTPError), an endpoint's and a page's asked-for values keep Nitro's answer.
function pageErrorsSource(): string {
	return `export default async (error, event) => {
	if (!error.unhandled || event.context.matchedRoute?.route !== '/**') return;
	const page = event.url.pathname;
	if (page === '/api' || page.startsWith('/api/')) return;
	if (new URL(event.req.url).pathname.startsWith(${JSON.stringify(`${PAGE_VALUES_PATH_PREFIX}/`)})) return;
	event.req[Symbol.for(${JSON.stringify(FAILED_REQUEST_SYMBOL)})] = true;
	// As Nitro's own route does: a static import would pull the page server out of its chunk.
	const { default: answer } = await import(${JSON.stringify(PAGE_ROUTE_MODULE)});
	return answer(event);
};
`;
}
