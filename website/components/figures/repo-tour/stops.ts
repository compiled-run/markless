// The repo tour's stops and side packages: names, real paths and files, and the one sentence each shows under the drawing.
export type P = [number, number];

/** The stops, in the order map.tsrx meets them. Paths and files are real (checked by repo-tour.test.ts); the last stop is the browser. */
export const STOPS = [
	{ name: 'core', path: 'packages/core/src/', files: ['framework-api.ts', 'vite.ts', 'render.ts'], says: 'map.tsrx imports state from core. Core also brings the Vite plugin that hands the file to the compiler.' },
	{ name: 'compiler', path: 'packages/compiler/src/', files: ['compile-module.ts', 'collect-diagnostics.ts', 'diagnostics.ts'], says: 'The compiler turns map.tsrx into small pieces of JavaScript: its state, what updates the page, and what each click runs.' },
	{ name: 'bundler', path: 'packages/bundler/src/', files: ['compile-store.ts', 'dev.ts', 'build/bundle-graph.ts'], says: 'The bundler groups those pieces into the files a browser downloads, both while you work and in the build.' },
	{ name: 'router', path: 'packages/router/src/', files: ['route-manifest.ts', 'vite/runtime/create-server-entry.ts', 'navigate.ts'], says: 'When someone opens /map, the router finds pages/map.tsrx and makes its HTML before the page is shown.' },
	{ name: 'serializer', path: 'packages/serializer/src/', files: ['payload-scripts.ts', 'protocol-client.ts'], says: "The serializer saves the page's state inside that HTML." },
	{ name: 'web', path: 'packages/web/src/', files: ['payload-resume.ts', 'event-resume.ts', 'render-to-stream.ts'], says: 'On the first click, web picks up from that saved state, without running map.tsrx again.' },
	{ name: 'runtime', path: 'packages/runtime/src/', files: ['graph.ts', 'graph-computed.ts', 'graph-scheduler.ts'], says: 'The runtime keeps pin up to date, and repaints only the parts of the page that show it.' },
	{ name: 'browser', path: 'localhost:3000/map', files: [], says: 'The page is live: change pin, and only the heading repaints.' },
];

/** Packages beside the route, each joined to the stop it leans on. */
export const SIDES = [
	{ name: 'create-markless', at: 0, end: [1.3, 0.55] as P, does: 'create-markless makes a new app from one of four starters.' },
	{ name: 'ui', at: 0, end: [4.2, 5.15] as P, does: '@markless/ui: accessible components you style yourself, built on core.' },
	{ name: 'typescript-plugin', at: 1, end: [7.7, 0.55] as P, does: '@markless/typescript-plugin gives your editor .tsrx support, using the compiler.' },
	{ name: 'vitest-browser', at: 5, end: [12.9, 9.6] as P, does: '@markless/vitest-browser renders components in browser tests, with core and web.' },
	{ name: 'analyzer', at: 7, end: [2.9, 9.6] as P, does: '@markless/analyzer checks an app running in a test browser, from page errors to the requests it makes.' },
];

