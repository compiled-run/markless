import type { Plugin } from 'vite';

// Nitro's dev middleware runs before Vite's proxy and answers extensionless paths itself; `_nitroHandled` is the flag Nitro reads to leave a request to Vite.
type DevRequest = { url?: string; _nitroHandled?: boolean };

// Matches a request URL the way Vite's proxy middleware matches its `server.proxy` keys.
function proxyKeyMatcher(key: string): (url: string) => boolean {
	if (key.startsWith('^')) {
		const pattern = new RegExp(key);
		return (url) => pattern.test(url);
	}
	return (url) => url.startsWith(key);
}

export function devProxyPrecedencePlugin(): Plugin {
	return {
		name: 'markless-router:dev-proxy-precedence',
		apply: 'serve',
		configureServer(server) {
			const matchers = Object.keys(server.config.server.proxy ?? {}).map(proxyKeyMatcher);
			if (matchers.length === 0) return;
			server.middlewares.use((req: DevRequest, _res, next) => {
				const url = req.url;
				if (url !== undefined && matchers.some((matches) => matches(url))) {
					req._nitroHandled = true;
				}
				next();
			});
		},
	};
}
