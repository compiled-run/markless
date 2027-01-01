import { createRouteDiscovery } from '@markless/router/vite/runtime/create-route-discovery';

const routeDiscovery = createRouteDiscovery(
	import.meta.glob(['/pages/**/*.tsui', '/pages/**/*.mdx', '/pages/**/*.md']),
);

export const pageModuleLoaders = routeDiscovery.pageModuleLoaders;
export const routeFileIds = routeDiscovery.routeFileIds;
