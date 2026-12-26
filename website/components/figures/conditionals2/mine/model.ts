// The mine figure's values: two levers asked in order, the one route the cart takes, and what the live region says.
export const ROUTES = ['gold', 'gems', 'rocks'] as const;
export type Route = (typeof ROUTES)[number];

/** The first thrown lever wins: lever one is asked before lever two, and with neither the cart runs to the end of the line. */
export function routeOf(first: boolean, second: boolean): Route {
	if (first) return 'gold';
	if (second) return 'gems';
	return 'rocks';
}

export function describeRoute(route: Route, changed: boolean): string {
	if (!changed) return 'Lever two moved, but the cart already turns off at the first points, so it still goes to the gold.';
	if (route === 'gold') return 'Lever one is thrown, so the cart turns off at the first points and goes to the gold. The rest of the track is not laid.';
	if (route === 'gems') return 'Lever one is not thrown and lever two is, so the cart goes to the gems. Only that track is laid.';
	return 'Neither lever is thrown, so the cart runs to the end of the line, to the rocks.';
}
