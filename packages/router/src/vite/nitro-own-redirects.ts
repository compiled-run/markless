import { IN_PLACE_LOCATION_HEADER } from '@markless/web/fns/in-place-headers';

const PLUGIN_ID = '#markless-router/own-redirects';

interface OwnRedirectsNitro {
	readonly options: {
		readonly virtual: Record<string, string>;
		readonly plugins: string[];
	};
}

/**
 * `Response.redirect` takes only a full address, and behind a proxy the app sees `http` where the visitor uses `https`.
 * A redirect to the address the app itself was asked at is sent as its path, which the browser reads against its own.
 */
export function ownRedirectsModule() {
	return {
		name: 'markless-router:own-redirects',
		setup({ options }: OwnRedirectsNitro) {
			options.virtual[PLUGIN_ID] = ownRedirectsSource;
			options.plugins.push(PLUGIN_ID);
		},
	};
}

const ownRedirectsSource = `const names = ['location', ${JSON.stringify(IN_PLACE_LOCATION_HEADER)}];
function ownPath(location, asked) {
	if (!location || !URL.canParse(location)) return;
	const { origin, username, password, pathname, search, hash } = new URL(location);
	if (origin !== new URL(asked).origin || username || password) return;
	// A path that starts with two slashes would name another site.
	return pathname.startsWith('//') ? undefined : pathname + search + hash;
}
export default function ownRedirects(nitroApp) {
	const { fetch } = nitroApp;
	nitroApp.fetch = async (request) => {
		const response = await fetch(request);
		for (const name of names) {
			const path = ownPath(response.headers.get(name), request.url);
			if (!path) continue;
			// The headers of Response.redirect cannot be written.
			const { status, statusText } = response;
			const headers = new Headers(response.headers);
			headers.set(name, path);
			return new Response(response.body, { status, statusText, headers });
		}
		return response;
	};
}
`;
