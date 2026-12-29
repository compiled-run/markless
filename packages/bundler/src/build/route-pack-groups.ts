import type { RouteInteractionClosures } from './interaction-closures.ts';
import {
	deferralPays,
	estimatedGzipKb,
	frameworkSplitPays,
	lazySiblingPays,
	mergeIntoWiderPack,
	PACK_COST_MODEL,
	revealSplitPays,
} from './pack-cost-model.ts';

// Code nothing needs at landing or navigation time; fetched on first import().
export const MARKLESS_DEFERRED_PACK = 'markless-deferred';
// Fetched with a page moved to in place, so it shares no file with code a landing or a press needs.
export const MARKLESS_RECORDS_PACK = `${MARKLESS_DEFERRED_PACK}-records`;
// Navigation-only code: fetched on navigation intent, never on a landing page.
export const MARKLESS_NAVIGATION_PACK_PREFIX = 'navigation:';
// A navigation pack of closed-arm templates: a landing page preloads it after its markup, a navigation with the rest.
const REVEAL_PACK_MARK = 'reveal:';
// What only a press that draws a part of a widget needs at once: such a page preloads it, any other fetches it once settled.
const PARTS_PACK = 'parts';

export function isMarklessDeferredPack(name: string | undefined): boolean {
	return name === MARKLESS_DEFERRED_PACK || !!name?.startsWith(`${MARKLESS_DEFERRED_PACK}-`);
}

/** Deferred packs plus the module-free facade chunks Rolldown emits in front of their entries. */
export function marklessDeferredChunkFileNames(
	chunks: Iterable<{
		readonly fileName: string;
		readonly name?: string;
		readonly imports: readonly string[];
		readonly moduleIds?: readonly string[];
	}>,
): Set<string> {
	const all = [...chunks];
	const deferred = new Set(
		all.filter((chunk) => isMarklessDeferredPack(chunk.name)).map((chunk) => chunk.fileName),
	);
	for (let grew = deferred.size > 0; grew;) {
		grew = false;
		for (const chunk of all)
			if (
				!deferred.has(chunk.fileName) &&
				chunk.moduleIds?.length === 0 &&
				chunk.imports.length > 0 &&
				chunk.imports.every((name) => deferred.has(name))
			) {
				deferred.add(chunk.fileName);
				grew = true;
			}
	}
	return deferred;
}

export function isMarklessNavigationPack(name: string | undefined): boolean {
	return !!name?.startsWith(MARKLESS_NAVIGATION_PACK_PREFIX);
}

export function isRevealPack(name: string | undefined): boolean {
	return name === PARTS_PACK || !!name?.startsWith(`${MARKLESS_NAVIGATION_PACK_PREFIX}${REVEAL_PACK_MARK}`);
}

export function isStartupPack(group: string): boolean {
	return !isMarklessDeferredPack(group) && !isMarklessNavigationPack(group);
}

export async function planRoutePackGroups(input: {
	readonly modules: ReadonlyMap<
		string,
		{
			readonly dependencies: readonly string[];
			readonly dynamicDependencies?: readonly string[];
			readonly source?: string;
			// Route root this module is materialized for; only real edges reach it, never source siblings.
			readonly reachedFrom?: string;
			// Only client navigation to this module's route runs it (route facade, route render data).
			readonly navigationOnly?: boolean;
			// Runs when a landing page dispatches its first event (resume and symbol modules, wake and settle entries).
			readonly firstEvent?: boolean;
			// One compiled event handler: runs only when its own event fires.
			readonly handler?: boolean;
			// Source length before tree-shaking; the planner's byte estimate.
			readonly size?: number;
			// App source, as opposed to framework or dependency code: it changes with nearly every deploy.
			readonly app?: boolean;
			// A file the author wrote, not one the compiler made from it: an app import() of it asks for it to load only there.
			readonly authored?: boolean;
			// A style module: its pack's one stylesheet is linked by every route loading the pack.
			readonly stylesheet?: boolean;
			// Never joins a pack that a route not reaching it loads.
			readonly pageOwn?: boolean;
		}
	>;
	readonly routes: ReadonlyMap<string, readonly string[]>;
	// Dynamic-import targets no payload record demands; code reachable only through them is deferred.
	readonly undemandedDynamicTargets?: ReadonlySet<string>;
	// Keeps a file of its own wherever a page can wait for it, whichever other page lands with it.
	readonly partModules?: ReadonlySet<string>;
	// Interaction closures per route. A route without them, or with a fallback, has unknown first use:
	// everything its landing page can reach is preloaded with that page.
	readonly closures?: readonly RouteInteractionClosures[];
	// Filled with the routes each shared:<id> code pack serves.
	readonly routeSets?: Map<string, ReadonlyArray<string>>;
	// Each page loads one route (router builds); an entry-rooted page may load all its roots at once.
	readonly pagesLoadOneRoute?: boolean;
	// Filled with the routes whose first event needs a lazy sibling pack at once; their route pack imports it.
	readonly eagerLazyRoutes?: Map<string, ReadonlyArray<string>>;
	// The style modules a source and the components it imports bring, in the order its imports run.
	readonly styleOrder?: (source: string) => Iterable<string> | undefined;
	// Filled with each route's style modules in the order its page applies them.
	readonly routeStyleOrders?: Map<string, readonly string[]>;
	// The largest file a navigation or deferred pack may become; a bigger one splits by source.
	readonly maxPackBytes?: number;
	// Filled with the routes whose closure reaches each module; a route importing another route's root counts as reaching what that route reaches.
	readonly moduleRoutes?: Map<string, ReadonlySet<string>>;
	// Gzip bytes of these modules' code joined in order; without it, size estimates stand in.
	readonly compressedBytes?: (ids: readonly string[]) => Promise<number>;
}): Promise<Map<string, string>> {
	const sources = new Map<string, string[]>();
	for (const [id, module] of input.modules) {
		if (!module.source || module.reachedFrom !== undefined) continue;
		push(sources, module.source, id);
	}
	const roots = new Map<string, string>();
	for (const [route, ids] of input.routes) {
		for (const id of ids) {
			if (!input.modules.has(id))
				throw new Error(`Markless route ${route} has missing root ${id}.`);
			roots.set(id, route);
		}
	}
	const owners = new Map<string, Set<string>>();
	const entered = new Map<string, Set<string>>();
	const walk = (route: string, start: Iterable<string>, visited: Set<string>) => {
		const reached: string[] = [];
		const pending = [...start];
		while (pending.length) {
			const id = pending.pop()!;
			if (visited.has(id)) continue;
			visited.add(id);
			if (roots.has(id) && roots.get(id) !== route) {
				add(entered, roots.get(id)!, route);
				continue;
			}
			const module = input.modules.get(id);
			if (!module) continue;
			add(owners, id, route);
			reached.push(id);
			pending.push(...module.dependencies, ...(module.dynamicDependencies ?? []));
		}
		return reached;
	};
	const visitedByRoute = new Map<string, Set<string>>();
	for (const [route, ids] of input.routes) {
		const visited = new Set<string>();
		walk(route, ids, visited);
		visitedByRoute.set(route, visited);
	}
	// A source sibling joins a route only when no route imports it; an imported one belongs to its importers.
	const imported = new Set(owners.keys());
	for (const [route, visited] of visitedByRoute) {
		const expanded = new Set<string>();
		let frontier = [...visited].filter((id) => owners.get(id)?.has(route));
		while (frontier.length) {
			const next: string[] = [];
			for (const id of frontier) {
				const source = input.modules.get(id)?.source;
				if (!source || expanded.has(source)) continue;
				expanded.add(source);
				const siblings = (sources.get(source) ?? []).filter(
					(sibling) => !imported.has(sibling),
				);
				next.push(...walk(route, siblings, visited));
			}
			frontier = next;
		}
	}
	if (input.moduleRoutes) {
		const enteredBy = new Map<string, ReadonlySet<string>>();
		for (const route of entered.keys()) {
			const reaching = new Set<string>();
			const pending = [route];
			while (pending.length)
				for (const importer of entered.get(pending.pop()!) ?? []) {
					if (reaching.has(importer)) continue;
					reaching.add(importer);
					pending.push(importer);
				}
			enteredBy.set(route, reaching);
		}
		for (const [id, routes] of owners) {
			const reaching = new Set(routes);
			for (const route of routes)
				for (const importer of enteredBy.get(route) ?? []) reaching.add(importer);
			input.moduleRoutes.set(id, reaching);
		}
	}
	// Code outside every route closure runs on any route, so it must never statically import a route-specific pack.
	const reachedOutsideRoutes = new Set<string>();
	const outside = [...input.modules.keys()].filter((id) => !owners.has(id));
	while (outside.length) {
		const id = outside.pop()!;
		for (const dependency of input.modules.get(id)?.dependencies ?? []) {
			if (roots.has(dependency) || !owners.has(dependency)) continue;
			if (reachedOutsideRoutes.has(dependency)) continue;
			reachedOutsideRoutes.add(dependency);
			outside.push(dependency);
		}
	}
	const routeSpecific = (id: string) =>
		owners.get(id)!.size < input.routes.size &&
		(owners.get(id)!.size === 1 || input.modules.get(id)?.reachedFrom !== undefined);
	// A route whose every root is navigation-only lands on nothing else, so its navigation code is its landing code.
	const rootedLandings = new Set(
		[...roots]
			.filter(([id]) => !input.modules.get(id)!.navigationOnly)
			.map(([, route]) => route),
	);
	const undemanded = input.undemandedDynamicTargets ?? new Set<string>();
	const reach = (landingOnly: boolean) => {
		const reached = new Set<string>();
		// Code outside every route closure (navigation, client render) pins what it reaches too.
		const pending = [...input.modules.keys()].filter((id) => roots.has(id) || !owners.has(id));
		while (pending.length) {
			const id = pending.pop()!;
			if (reached.has(id)) continue;
			const module = input.modules.get(id);
			if (landingOnly && module?.navigationOnly && roots.has(id)) continue;
			reached.add(id);
			if (!module) continue;
			pending.push(...module.dependencies);
			for (const target of module.dynamicDependencies ?? [])
				if (landingOnly || !undemanded.has(target)) pending.push(target);
			if (module.source) pending.push(...(sources.get(module.source) ?? []));
		}
		return reached;
	};
	const eager = reach(false);
	// What only a navigation-only root reaches runs on navigation alone; any landing import, even a lazy one, keeps it.
	const landing = reach(true);

	// Each eager module lands in one tier per route: first use (preloaded with the page, one round),
	// render (only a client render runs it: navigation packs), or neither (fetched on demand).
	const firstUse = new Map<string, Set<string>>();
	const render = new Map<string, Set<string>>();
	const reveal = new Map<string, Set<string>>();
	const known = new Set<string>();
	for (const route of input.closures ?? []) {
		if (route.fallback) continue;
		known.add(route.route);
		for (const consumer of route.consumers)
			for (const id of consumer.modules)
				add(
					consumer.kind === 'render'
						? render
						: consumer.kind === 'reveal'
							? reveal
							: firstUse,
					id,
					route.route,
				);
	}
	const planned = [...owners.keys()].filter(
		(id) => eager.has(id) && !(reachedOutsideRoutes.has(id) && routeSpecific(id)),
	);
	for (const id of planned)
		for (const route of owners.get(id)!)
			if (!known.has(route))
				add(landing.has(id) || !rootedLandings.has(route) ? firstUse : render, id, route);
	const gzipKb = (ids: readonly string[]) =>
		estimatedGzipKb(ids.reduce((sum, id) => sum + (input.modules.get(id)?.size ?? 0), 0));
	// A tier too small to pay for its own file rides the landing packs of the routes that reach it.
	// A closed arm's templates leave the resume module for a pack of their own when the split pays.
	// Only a page the router's server writes preloads that pack; code outside the routes keeps them in its landing.
	// Code some first use already lands with keeps landing wherever an arm needs it, as when arms rode their actions.
	const outsidePages = reachedOutsidePages(input.modules, owners, roots);
	const parts = planned.filter(
		(id) =>
			input.partModules?.has(id) &&
			!outsidePages.has(id) &&
			[...(reveal.get(id) ?? [])].some((route) => !firstUse.get(id)?.has(route)),
	);
	for (const id of parts) for (const tier of [firstUse, reveal]) tier.delete(id);
	for (const id of planned)
		if (reveal.has(id) && (firstUse.has(id) || outsidePages.has(id)))
			for (const route of reveal.get(id)!) add(firstUse, id, route);
	const revealPacks = new Map<string, string[]>();
	for (const id of planned)
		if (!firstUse.has(id) && reveal.has(id)) push(revealPacks, routeKey(reveal.get(id)!), id);
	for (const [key, ids] of revealPacks) {
		const routes = new Set(routesOf(key));
		const landing = planned.filter((id) =>
			[...(firstUse.get(id) ?? [])].some((route) => routes.has(route)),
		);
		if (await revealPays(ids, landing, input.modules, input.compressedBytes, gzipKb)) continue;
		for (const id of ids) firstUse.set(id, reveal.get(id)!);
		revealPacks.delete(key);
	}
	const renderIds = planned.filter((id) => !parts.includes(id) && !firstUse.has(id) && !reveal.has(id) && render.has(id));
	const deferRender = deferralPays(gzipKb(renderIds));
	if (!deferRender) for (const id of renderIds) firstUse.set(id, render.get(id)!);
	let idleIds = planned.filter(
		(id) => !parts.includes(id) && !firstUse.has(id) && !reveal.has(id) && !render.has(id),
	);
	if (!deferralPays(gzipKb(idleIds))) {
		// The author's import() is a request to load later, so its code stays out of the landing at any size.
		const asked = authoredLazyCode(input.modules, new Set(idleIds));
		for (const id of idleIds) if (!asked.has(id)) firstUse.set(id, owners.get(id)!);
		idleIds = idleIds.filter((id) => asked.has(id));
	}

	const ownKey = (id: string, routes: ReadonlySet<string>) =>
		`${routeKey(routes)}${input.modules.get(id)?.pageOwn ? OWN_MARK : ''}`;
	const groups = new Map<string, string>();
	for (const id of owners.keys())
		if (!eager.has(id) && !(reachedOutsideRoutes.has(id) && routeSpecific(id)))
			groups.set(id, MARKLESS_DEFERRED_PACK);
	const critical = new Map<string, string[]>();
	for (const id of planned) {
		const routes = firstUse.get(id);
		if (!routes) continue;
		// A route pack carries only code no other route can reach; loading it elsewhere loads the route.
		// Code several routes need lands in one file either way, so it is weighed as one: a small part of it adds no file.
		const foreign = routes.size === 1 && [...owners.get(id)!].some((route) => !routes.has(route));
		push(critical, `${ownKey(id, routes)}${foreign ? SHARED_MARK : ''}`, id);
	}
	const landingRoutes = new Set([...critical.keys()].flatMap(routesOf));
	// Code first used on these routes that another route loads later would hand it a page-own module of the same pack.
	const loadedElsewhere = (key: string, routes: readonly string[]) =>
		(critical.get(key) ?? []).some((id) => owners.get(id)!.size > routes.length);
	// A wider pack than the routes that reach it would charge the others.
	for (const [marked, ids] of critical) {
		const routes = routesOf(marked);
		const key = routes.join(ROUTE_KEY_SEPARATOR);
		const ownFile = marked.includes(OWN_MARK) && loadedElsewhere(key, routes);
		const name =
			routes.length === 1 && !marked.includes(SHARED_MARK)
				? `route:${routes[0]}`
				: routes.length === landingRoutes.size ||
					  !input.pagesLoadOneRoute ||
					  (!marked.includes(OWN_MARK) &&
							mergeIntoWiderPack({
								gzipKb: gzipKb(ids),
								loadersNeeding: routes.length,
								loadersNotNeeding: landingRoutes.size - routes.length,
								msPerGzipKb: PACK_COST_MODEL.bootMsPerGzipKb,
							}))
					? 'shared'
					: `shared:${routeSetId(ownFile ? marked : key)}`;
		if (name.startsWith('shared:')) input.routeSets?.set(name, routes);
		for (const id of ids) groups.set(id, name);
	}
	for (const [key, ids] of revealPacks) {
		const routes = routesOf(key);
		const label = routes.length === 1 ? routes[0] : routeSetId(key);
		for (const id of ids)
			groups.set(id, `${MARKLESS_NAVIGATION_PACK_PREFIX}${REVEAL_PACK_MARK}${label}`);
	}
	for (const id of parts) groups.set(id, PARTS_PACK);
	if (deferRender) {
		const rendered = new Map<string, string[]>();
		for (const id of renderIds) push(rendered, ownKey(id, render.get(id)!), id);
		const renderRoutes = new Set([...rendered.keys()].flatMap(routesOf));
		for (const [marked, ids] of rendered) {
			const routes = routesOf(marked);
			const key = routes.join(ROUTE_KEY_SEPARATOR);
			const name =
				routes.length === 1
					? `${MARKLESS_NAVIGATION_PACK_PREFIX}${routes[0]}`
					: routes.length === renderRoutes.size ||
						  (!marked.includes(OWN_MARK) &&
								mergeIntoWiderPack({
									gzipKb: gzipKb(ids),
									loadersNeeding: routes.length,
									loadersNotNeeding: renderRoutes.size - routes.length,
									msPerGzipKb: PACK_COST_MODEL.interactionMsPerGzipKb,
								}))
						? `${MARKLESS_NAVIGATION_PACK_PREFIX}shared`
						: `${MARKLESS_NAVIGATION_PACK_PREFIX}shared:${routeSetId(key)}`;
			for (const id of ids) groups.set(id, name);
		}
	}
	if (idleIds.length > 0) {
		const deferred = new Map<string, string[]>();
		for (const id of idleIds) push(deferred, ownKey(id, owners.get(id)!), id);
		const reachingRoutes = new Set([...deferred.keys()].flatMap(routesOf));
		for (const [marked, ids] of deferred) {
			const routes = routesOf(marked);
			const key = routes.join(ROUTE_KEY_SEPARATOR);
			const wide =
				routes.length === reachingRoutes.size ||
				(!marked.includes(OWN_MARK) &&
					mergeIntoWiderPack({
						gzipKb: gzipKb(ids),
						loadersNeeding: routes.length,
						loadersNotNeeding: reachingRoutes.size - routes.length,
						msPerGzipKb: PACK_COST_MODEL.interactionMsPerGzipKb,
					}));
			const name = wide
				? MARKLESS_DEFERRED_PACK
				: `${MARKLESS_DEFERRED_PACK}-${routeSetId(key)}`;
			for (const id of ids) groups.set(id, name);
		}
		// One level deep: deferred code rides the navigation or deferred pack it imports, one fetch away.
		for (let moved = true; moved;) {
			moved = false;
			for (const id of idleIds) {
				const own = groups.get(id)!;
				if (!isMarklessDeferredPack(own)) continue;
				const target = input.modules
					.get(id)!
					.dependencies.map((dependency) => groups.get(dependency))
					.filter(
						(name): name is string =>
							name !== undefined &&
							name !== own &&
							(isMarklessNavigationPack(name) || isMarklessDeferredPack(name)),
					)
					.sort()[0];
				if (!target) continue;
				for (const other of idleIds)
					if (groups.get(other) === own) groups.set(other, target);
				moved = true;
			}
		}
	}
	for (const [id, pack] of alternativeDeferredPacks(input.modules, groups)) groups.set(id, pack);
	// Entry-rooted builds resolve symbols through their source's symbol chunk, so their packs stay whole.
	return packStyleModulesInImportRuns(
		splitOversizedLazyPacks(
			input.pagesLoadOneRoute
				? splitOversizedStartupPacks(
						splitFrameworkFromApp(
							splitStartupPacksByStaticReach(groups, roots, sources, owners, input),
							input,
						),
						input,
					)
				: groups,
			input,
		),
		roots,
		owners,
		input,
	);
}

// A pack's style modules become one stylesheet that every route loading the pack links, so style modules share a
// pack only when every route reaching them imports them back to back: a page then links exactly its own rules, in
// its own import order.
function packStyleModulesInImportRuns(
	groups: Map<string, string>,
	roots: ReadonlyMap<string, string>,
	owners: ReadonlyMap<string, ReadonlySet<string>>,
	input: Parameters<typeof planRoutePackGroups>[0],
): Map<string, string> {
	const placed = (id: string) =>
		!!input.modules.get(id)?.stylesheet && groups.has(id) && owners.has(id);
	const styleModules = [...input.modules.keys()].filter(placed).sort();
	// An entry-rooted page may load all its roots at once, so no root's sheet is foreign to it.
	if (styleModules.length === 0 || !input.pagesLoadOneRoute) return groups;
	const next = new Map<string, Map<string, string | undefined>>();
	for (const [route, ids] of input.routes) {
		const order: string[] = [];
		const seen = new Set<string>();
		for (const source of new Set(ids.map((id) => input.modules.get(id)?.source)))
			for (const id of (source && input.styleOrder?.(source)) || [])
				if (!seen.has(id) && placed(id) && owners.get(id)!.has(route)) {
					seen.add(id);
					order.push(id);
				}
		// What the source's import order misses (a style module a plain module imports) follows in graph order.
		const visit = (start: string) => {
			const stack: Array<[string, number]> = [[start, 0]];
			seen.add(start);
			while (stack.length) {
				const top = stack[stack.length - 1]!;
				const module = input.modules.get(top[0]);
				const edges = [
					...(module?.dependencies ?? []),
					...(module?.dynamicDependencies ?? []),
				];
				const index = edges
					.slice(top[1])
					.findIndex(
						(id) =>
							!seen.has(id) &&
							owners.get(id)?.has(route) &&
							(!roots.has(id) || roots.get(id) === route),
					);
				if (index < 0) {
					if (placed(top[0])) order.push(top[0]);
					stack.pop();
					continue;
				}
				const id = edges[top[1] + index]!;
				top[1] += index + 1;
				seen.add(id);
				stack.push([id, 0]);
			}
		};
		for (const id of ids) if (!seen.has(id)) visit(id);
		// Style modules only a source sibling reaches follow in a stable order.
		for (const id of styleModules)
			if (!seen.has(id) && owners.get(id)!.has(route)) order.push(id);
		input.routeStyleOrders?.set(route, order);
		order.forEach((id, index) => {
			const after = next.get(id) ?? new Map<string, string | undefined>();
			after.set(route, order[index + 1]);
			next.set(id, after);
		});
	}
	const followedBy = (id: string) => {
		const after = new Set(next.get(id)?.values());
		const [only] = after;
		return after.size === 1 &&
			only !== undefined &&
			routeKey(owners.get(only)!) === routeKey(owners.get(id)!)
			? only
			: undefined;
	};
	// Following `id` on every route of one shared route set, `after` has no other predecessor.
	const hasLeader = new Set<string>();
	for (const id of next.keys()) {
		const after = followedBy(id);
		if (after) hasLeader.add(after);
	}
	const runs: string[][] = [];
	for (const id of [...next.keys()].sort()) {
		if (hasLeader.has(id)) continue;
		const run = [id];
		for (let after = followedBy(id); after && hasLeader.has(after); after = followedBy(after))
			run.push(after);
		runs.push(run);
	}
	// A page links a sheet only when it reaches one of the sheet's style modules, so a pack may host any one run.
	// A pack of style modules alone still ships a JS file (Rolldown's init export), so a run first takes the pack
	// serving exactly its routes, then the pack it was planned into or a piece of it, and only then a pack of its own.
	const packed = new Set(groups.values());
	const packFor = new Map<string, string>();
	for (const route of input.routes.keys())
		if (packed.has(`route:${route}`)) packFor.set(route, `route:${route}`);
	for (const [pack, routes] of input.routeSets ?? [])
		if (packed.has(pack)) packFor.set(routeKey(new Set(routes)), pack);
	const hosts = new Map<string[], string>();
	const hosting = new Set<string>();
	const host = (run: string[], pack: string | undefined) => {
		if (!pack || hosting.has(pack) || hosts.has(run)) return;
		hosts.set(run, pack);
		hosting.add(pack);
	};
	for (const run of runs) host(run, packFor.get(routeKey(owners.get(run[0]!)!)));
	for (const run of runs) host(run, groups.get(run[0]!));
	// Any startup pack every route of the run lands with: its pieces and lazy sibling are preloaded with it.
	const served = new Map<string, ReadonlySet<string>>();
	for (const pack of packed) {
		const base = packOfPiece(startupPackOfLazy(pack));
		const routes = base.startsWith('route:')
			? [base.slice('route:'.length)]
			: base === 'shared'
				? [...input.routes.keys()]
				: input.routeSets?.get(base);
		if (routes && isStartupPack(pack)) served.set(pack, new Set(routes));
	}
	const landers = [...served].sort(
		([a, left], [b, right]) => left.size - right.size || (a < b ? -1 : a > b ? 1 : 0),
	);
	for (const run of runs) {
		const routes = owners.get(run[0]!)!;
		for (const [pack, serves] of landers)
			if ([...routes].every((route) => serves.has(route))) host(run, pack);
	}
	for (const run of runs) {
		const name =
			hosts.get(run) ?? `${STYLE_PACK_PREFIX}${routeSetId(run.join(ROUTE_KEY_SEPARATOR))}`;
		for (const member of run) groups.set(member, name);
	}
	return groups;
}

const STYLE_PACK_PREFIX = 'style:';

// A routed page preloads every piece of its startup pack at once; pieces cut from the pack's execution order import only earlier pieces.
function splitOversizedStartupPacks(
	groups: Map<string, string>,
	input: Parameters<typeof planRoutePackGroups>[0],
): Map<string, string> {
	const cap = input.maxPackBytes;
	if (!cap) return groups;
	const packs = new Map<string, string[]>();
	for (const [id, group] of groups) if (isStartupPack(group)) push(packs, group, id);
	const sizeOf = (id: string) =>
		(input.modules.get(id)?.size ?? 0) + PACK_COST_MODEL.packedModuleWrapperBytes;
	const routeRoots = [...input.routes.values()].flat();
	for (const [group, ids] of packs) {
		if (ids.reduce((sum, id) => sum + sizeOf(id), 0) <= cap) continue;
		const members = new Set(ids);
		const order: string[] = [];
		const seen = new Set<string>();
		const visit = (start: string) => {
			const stack: Array<[string, number]> = [[start, 0]];
			seen.add(start);
			while (stack.length) {
				const top = stack[stack.length - 1]!;
				const dependencies = input.modules.get(top[0])?.dependencies ?? [];
				const next = dependencies
					.slice(top[1])
					.findIndex((dependency) => members.has(dependency) && !seen.has(dependency));
				if (next < 0) {
					order.push(top[0]);
					stack.pop();
					continue;
				}
				const dependency = dependencies[top[1] + next]!;
				top[1] += next + 1;
				seen.add(dependency);
				stack.push([dependency, 0]);
			}
		};
		for (const id of [...routeRoots.filter((id) => members.has(id)), ...[...ids].sort()])
			if (!seen.has(id)) visit(id);
		let piece = 1;
		let filled = 0;
		for (const id of order) {
			const size = sizeOf(id);
			if (filled > 0 && filled + size > cap) {
				piece++;
				filled = 0;
			}
			filled += size;
			if (piece > 1) groups.set(id, `${group}~${piece}`);
		}
	}
	return groups;
}

// Nothing preloads a navigation or deferred pack, so cutting one into files under the cap costs no extra round.
function splitOversizedLazyPacks(
	groups: Map<string, string>,
	input: Parameters<typeof planRoutePackGroups>[0],
): Map<string, string> {
	const cap = input.maxPackBytes;
	if (!cap) return groups;
	const packs = new Map<string, string[]>();
	for (const [id, group] of groups) if (!isStartupPack(group)) push(packs, group, id);
	const sizeOf = (id: string) =>
		(input.modules.get(id)?.size ?? 0) + PACK_COST_MODEL.packedModuleWrapperBytes;
	for (const [group, ids] of packs) {
		if (ids.reduce((sum, id) => sum + sizeOf(id), 0) <= cap) continue;
		const bySource = new Map<string, string[]>();
		for (const id of ids) push(bySource, input.modules.get(id)?.source ?? id, id);
		let part = 0;
		let filled = Infinity;
		for (const [, members] of [...bySource].sort(([left], [right]) =>
			left.localeCompare(right),
		)) {
			const size = members.reduce((sum, id) => sum + sizeOf(id), 0);
			if (filled + size > cap) {
				part++;
				filled = 0;
			}
			filled += size;
			for (const id of members)
				groups.set(id, part === 1 ? group : `${group}${PACK_PART_MARK}${part}`);
		}
	}
	return groups;
}

function splitFrameworkFromApp(
	groups: Map<string, string>,
	input: Parameters<typeof planRoutePackGroups>[0],
): Map<string, string> {
	const halves = new Map<string, { app: string[]; framework: string[] }>();
	for (const [id, group] of groups) {
		if (!isStartupPack(group)) continue;
		const half = halves.get(group) ?? { app: [], framework: [] };
		halves.set(group, half);
		(input.modules.get(id)?.app ? half.app : half.framework).push(id);
	}
	const gzipKb = (ids: readonly string[]) =>
		estimatedGzipKb(ids.reduce((sum, id) => sum + (input.modules.get(id)?.size ?? 0), 0));
	for (const [group, half] of halves) {
		if (
			!frameworkSplitPays({
				appGzipKb: gzipKb(half.app),
				frameworkGzipKb: gzipKb(half.framework),
			})
		)
			continue;
		for (const id of half.framework) groups.set(id, `${group}${FRAMEWORK_PIECE}`);
	}
	return groups;
}

// A landing root's static imports evaluate before its first event handler can run, so the code of a startup
// pack those roots reach only through import() moves to a lazy sibling pack preloaded in the same round.
function splitStartupPacksByStaticReach(
	groups: Map<string, string>,
	roots: ReadonlyMap<string, string>,
	sources: ReadonlyMap<string, readonly string[]>,
	owners: ReadonlyMap<string, ReadonlySet<string>>,
	input: Parameters<typeof planRoutePackGroups>[0],
): Map<string, string> {
	const gzipKbOf = (ids: readonly string[]) =>
		estimatedGzipKb(ids.reduce((sum, id) => sum + (input.modules.get(id)?.size ?? 0), 0));
	const flagged = [...input.modules.values()].some((module) => module.firstEvent !== undefined);
	const seed = (id: string) => {
		const module = input.modules.get(id);
		return !!module && !module.navigationOnly && (!flagged || !!module.firstEvent);
	};
	const handler = (id: string) => !!input.modules.get(id)?.handler;
	// Each source's first-event siblings, sorted once: every module visit of every route walked them again.
	const seedSiblings = new Map<string, { readonly id: string; readonly handler: boolean }[]>();
	const seedSiblingsOf = (source: string) => {
		let list = seedSiblings.get(source);
		if (!list)
			seedSiblings.set(
				source,
				(list = (sources.get(source) ?? [])
					.filter(seed)
					.map((id) => ({ id, handler: handler(id) }))),
			);
		return list;
	};
	// Static imports and first-event siblings from `start`, outside `path`; handler siblings are only collected.
	const closure = (route: string, start: readonly string[], path: ReadonlySet<string>) => {
		const reached = new Set<string>();
		const handlers = new Set<string>();
		const pending = [...start];
		while (pending.length) {
			const id = pending.pop()!;
			if (path.has(id) || reached.has(id) || (roots.has(id) && roots.get(id) !== route))
				continue;
			const module = input.modules.get(id);
			if (!module) continue;
			reached.add(id);
			pending.push(...module.dependencies);
			if (!module.source) continue;
			for (const sibling of seedSiblingsOf(module.source))
				if (sibling.id !== id)
					if (sibling.handler) handlers.add(sibling.id);
					else pending.push(sibling.id);
		}
		return { reached, handlers };
	};
	// What a first event on some route statically reaches. A handler whose own imports would add a
	// file's worth of code stays off the path: only its own event waits for it.
	const staticReach = new Set<string>();
	// Listed once: filtering every owner for each route was quadratic in the page count.
	const ownHandlers = new Map<string, string[]>();
	for (const [id, routes] of owners)
		if (routes.size === 1 && seed(id) && handler(id)) push(ownHandlers, [...routes][0]!, id);
	for (const [route, ids] of input.routes) {
		const visited = new Set<string>();
		const first = closure(
			route,
			ids.filter((id) => seed(id) && !handler(id)),
			visited,
		);
		for (const id of first.reached) visited.add(id);
		// A handler only this page reaches rides its route pack; one other routes share keeps its shared pack whole.
		const candidates = [...first.handlers, ...(ownHandlers.get(route) ?? [])];
		while (candidates.length) {
			const id = candidates.pop()!;
			if (visited.has(id)) continue;
			const extra = closure(route, [id], visited);
			const imported = [...extra.reached].filter((reached) => reached !== id);
			if (deferralPays(gzipKbOf(imported))) continue;
			for (const reached of extra.reached) visited.add(reached);
			candidates.push(...extra.handlers);
		}
		for (const id of visited) staticReach.add(id);
	}
	const known = new Map(
		(input.closures ?? [])
			.filter((route) => !route.fallback)
			.map((route) => [route.route, route]),
	);
	// A first event the compiler serves on no lean dispatch path runs the full resume runtime at once.
	const firstEventNeedsRuntime = (route: string) =>
		!known.has(route) ||
		known
			.get(route)!
			.consumers.some((consumer) => consumer.kind === 'action' && !consumer.lean);
	const firstEventIsLean = (route: string) =>
		!firstEventNeedsRuntime(route) &&
		known.get(route)!.consumers.some((consumer) => consumer.kind === 'action');
	const routePacks = new Set([...groups.values()].filter((group) => group.startsWith('route:')));
	const lazy = new Map<string, string[]>();
	const packSizes = new Map<string, number>();
	for (const [id, group] of groups) {
		if (!isStartupPack(group)) continue;
		packSizes.set(group, (packSizes.get(group) ?? 0) + 1);
		if (!staticReach.has(id)) push(lazy, group, id);
	}
	for (const [group, ids] of lazy) {
		if (ids.length === packSizes.get(group)) continue;
		const loaders = new Set(ids.flatMap((id) => [...(owners.get(id) ?? [])]));
		const eager = [...loaders].filter(firstEventNeedsRuntime);
		const loadersSpedUp = [...loaders].filter(firstEventIsLean).length;
		if (!lazySiblingPays({ gzipKb: gzipKbOf(ids), loadersSpedUp, loaders: loaders.size }))
			continue;
		// Such a route evaluates the lazy half with its own route pack, so it needs one.
		if (eager.some((route) => !routePacks.has(`route:${route}`))) continue;
		const name = lazyStartupPackName(group);
		for (const id of ids) groups.set(id, name);
		if (eager.length) input.eagerLazyRoutes?.set(name, eager.sort());
	}
	return groups;
}

export function lazyStartupPackName(group: string): string {
	return group.replace(/^(route|shared)/, `$1${LAZY_PACK_MARK}`);
}

// The startup pack a lazy sibling was cut from; any other name is returned as is.
export function startupPackOfLazy(name: string): string {
	return name.replace(new RegExp(`^(route|shared)${LAZY_PACK_MARK}`), '$1');
}

const LAZY_PACK_MARK = '-lazy';
const PACK_PART_MARK = '-part';

// The pack a startup piece was cut from: the framework half and size-capped pieces serve the same routes.
export function packOfPiece(name: string): string {
	return name.replace(PACK_PIECES, '');
}

const PACK_PIECES = /(?:~\d+)+$/;

// The pack a size-capped file was cut from: its parts serve the same routes.
export function packOfPart(name: string): string {
	return name.replace(new RegExp(`${PACK_PART_MARK}\\d+$`), '');
}

// A piece of a pack serves the same routes as the pack; lazy-module facades read `~<n>` as such.
const FRAMEWORK_PIECE = '~1';

const ROUTE_KEY_SEPARATOR = '\n';
const SHARED_MARK = '\t';
const OWN_MARK = '\v';
const GZIP_WINDOW_BYTES = 32 * 1024;

function routeKey(routes: ReadonlySet<string>): string {
	return [...routes].sort().join(ROUTE_KEY_SEPARATOR);
}

// Pack names become file-name inputs, so a route set is named by a stable digest, not listed.
function routeSetId(key: string): string {
	let hash = 0x811c9dc5;
	for (let index = 0; index < key.length; index++)
		hash = Math.imul(hash ^ key.charCodeAt(index), 0x01000193) >>> 0;
	return hash.toString(36);
}

async function revealPays(
	ids: readonly string[],
	landing: readonly string[],
	modules: ReadonlyMap<string, { readonly size?: number; readonly dependencies: readonly string[] }>,
	compressedBytes: ((ids: readonly string[]) => Promise<number>) | undefined,
	gzipKb: (ids: readonly string[]) => number,
): Promise<boolean> {
	if (!compressedBytes) return deferralPays(gzipKb(ids));
	// The arm's file brings its static imports; those the landing does not hold download with it.
	const held = new Set([...landing, ...ids]);
	const imports: string[] = [];
	const pending = [...ids];
	while (pending.length)
		for (const dependency of modules.get(pending.pop()!)?.dependencies ?? []) {
			if (held.has(dependency) || !modules.has(dependency)) continue;
			held.add(dependency);
			imports.push(dependency);
			pending.push(dependency);
		}
	// Gzip looks back one window, so the landing's end tells what the arm adds to it.
	let start = landing.length;
	for (let size = 0; start > 0 && size < GZIP_WINDOW_BYTES; )
		size += modules.get(landing[--start]!)?.size ?? 0;
	const landingEnd = landing.slice(start);
	const [armGzipBytes, importsGzipBytes, landingGzipBytes, togetherGzipBytes] = await Promise.all([
		compressedBytes(ids),
		imports.length ? compressedBytes(imports) : 0,
		compressedBytes(landingEnd),
		compressedBytes([...landingEnd, ...ids]),
	]);
	return revealSplitPays({ armGzipBytes, importsGzipBytes, landingGzipBytes, togetherGzipBytes });
}

// Route modules that code outside every route reaches, by static or lazy import, short of another route's root.
function reachedOutsidePages(
	modules: ReadonlyMap<
		string,
		{ readonly dependencies: readonly string[]; readonly dynamicDependencies?: readonly string[] }
	>,
	owners: ReadonlyMap<string, ReadonlySet<string>>,
	roots: ReadonlyMap<string, string>,
): Set<string> {
	const reached = new Set<string>();
	const pending = [...modules.keys()].filter((id) => !owners.has(id) && !roots.has(id));
	while (pending.length) {
		const module = modules.get(pending.pop()!);
		const dependencies = [...(module?.dependencies ?? []), ...(module?.dynamicDependencies ?? [])];
		for (const dependency of dependencies) {
			if (roots.has(dependency) || !owners.has(dependency) || reached.has(dependency)) continue;
			reached.add(dependency);
			pending.push(dependency);
		}
	}
	return reached;
}

function routesOf(key: string): string[] {
	return key.replace(SHARED_MARK, '').replace(OWN_MARK, '').split(ROUTE_KEY_SEPARATOR);
}

function add<K, V>(map: Map<K, Set<V>>, key: K, value: V) {
	const values = map.get(key);
	if (values) values.add(value);
	else map.set(key, new Set([value]));
}

function push<K, V>(map: Map<K, V[]>, key: K, value: V) {
	const values = map.get(key);
	if (values) values.push(value);
	else map.set(key, [value]);
}

/** The app code of `idle` that only an app module's import() of an authored file reaches. */
function authoredLazyCode(
	modules: Parameters<typeof planRoutePackGroups>[0]['modules'],
	idle: ReadonlySet<string>,
): Set<string> {
	const asked = new Set<string>();
	const pending: string[] = [];
	for (const module of modules.values())
		if (module.app)
			for (const target of module.dynamicDependencies ?? [])
				if (modules.get(target)?.authored) pending.push(target);
	while (pending.length) {
		const id = pending.pop()!;
		const module = modules.get(id);
		if (!module?.app || !idle.has(id) || asked.has(id)) continue;
		asked.add(id);
		pending.push(...module.dependencies, ...(module.dynamicDependencies ?? []));
	}
	// What the rest of the idle code imports statically goes where that code goes.
	const beside = [...idle].filter((id) => !asked.has(id));
	while (beside.length)
		for (const dependency of modules.get(beside.pop()!)?.dependencies ?? [])
			if (asked.delete(dependency)) beside.push(dependency);
	return asked;
}

/**
 * An app module's import() of app code loads that code alone, so each such target, with the app code
 * it reaches, leaves the deferred pack every deferred module shares: loading a framework capability
 * never downloads app code, and loading one target never downloads another. App code several targets
 * reach gets one pack per set of targets reaching it.
 */
function alternativeDeferredPacks(
	modules: ReadonlyMap<
		string,
		{
			readonly dependencies: readonly string[];
			readonly dynamicDependencies?: readonly string[];
			readonly app?: boolean;
		}
	>,
	groups: ReadonlyMap<string, string>,
): Map<string, string> {
	const deferred = (id: string) => groups.get(id) === MARKLESS_DEFERRED_PACK;
	const alternatives = new Set<string>();
	const entries = new Set<string>();
	for (const [id, module] of modules) {
		const targets = (module.dynamicDependencies ?? []).filter(deferred);
		for (const target of targets) if (!deferred(id)) entries.add(target);
		if (!module.app) continue;
		for (const target of targets) if (modules.get(target)?.app) alternatives.add(target);
	}
	const packs = new Map<string, string>();
	if (alternatives.size === 0) return packs;
	const closure = (from: string, stop: (id: string) => boolean) => {
		const reached = new Set<string>();
		const pending = [from];
		for (let id = pending.pop(); id !== undefined; id = pending.pop()) {
			if (reached.has(id) || !deferred(id) || (id !== from && stop(id))) continue;
			reached.add(id);
			const module = modules.get(id);
			pending.push(...(module?.dependencies ?? []), ...(module?.dynamicDependencies ?? []));
		}
		return reached;
	};
	// Deferred code another entry also reaches stays in the shared deferred pack.
	const shared = new Set<string>();
	for (const entry of entries)
		if (!alternatives.has(entry))
			for (const id of closure(entry, (id) => alternatives.has(id))) shared.add(id);
	const reachedBy = new Map<string, string[]>();
	for (const root of [...alternatives].sort())
		for (const id of closure(root, (id) => alternatives.has(id))) push(reachedBy, id, root);
	const labels = new Map<string, string>();
	for (const [id, roots] of [...reachedBy].sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))) {
		if (shared.has(id) || !modules.get(id)?.app) continue;
		const key = roots.join('\0');
		if (!labels.has(key)) labels.set(key, `${MARKLESS_DEFERRED_PACK}-alt${labels.size}`);
		packs.set(id, labels.get(key)!);
	}
	return packs;
}
