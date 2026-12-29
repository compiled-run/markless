const PLUGIN_ID = '#markless-router/public-html-cache';

interface PublicHtmlCacheNitro {
	readonly options: {
		readonly preset?: string;
		readonly serveStatic?: boolean | string;
		readonly plugins: string[];
		readonly virtual: Record<string, string>;
	};
}

/** Where the server sends its own files, a browser asks again before it shows an HTML file it kept: a deploy changes the file, not its address. */
export function publicHtmlCacheModule() {
	return {
		name: 'markless-router:public-html-cache',
		setup({ options }: PublicHtmlCacheNitro) {
			if (options.preset === 'nitro-prerender' || !options.serveStatic) return;
			options.virtual[PLUGIN_ID] = serverPluginSource;
			options.plugins.push(PLUGIN_ID);
		},
	};
}

// The hook sees the page path of a fragment request, as Nitro's file handler does.
const serverPluginSource = `import assets from '#nitro/virtual/public-assets-data';
const decoded = (path) => {
	try {
		return decodeURI(path);
	} catch {
		return path;
	}
};
const isHtmlFile = (pathname) => {
	const path = decoded(pathname);
	const folder = path.endsWith('/') ? path.slice(0, -1) : path;
	const file = assets[folder] ?? assets[folder + '/index.html'];
	return file?.type?.startsWith('text/html') === true;
};
export default function publicHtmlCache(nitroApp) {
	nitroApp.hooks?.hook('response', ({ headers }, { req, url }) => {
		if (req.method !== 'GET' && req.method !== 'HEAD') return;
		if (!headers.has('cache-control') && isHtmlFile(url.pathname)) headers.set('cache-control', 'no-cache');
	});
}
`;
