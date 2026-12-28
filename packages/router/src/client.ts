// The browser side of an app that swaps pages by itself, for the router's own client entry. Kept out of the package's
// main entry, so `navigate()` and the rest of it never bring the code that draws a whole page in the browser.
export { startRouteUpdateRenderer } from './route-renderer.ts';
export { __marklessRouterStartSpaNavigation, ensureNavigationRuntime } from './spa-navigation.ts';
