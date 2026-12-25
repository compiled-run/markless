// Joins Dragon's per-page style exports into the one style file an app ships (styles-contract.md beside nav-contract.md).
export const NATIVE_APP_STYLE_VERSION = 'markless.native-app-style/0';

/** The Dragon export schema an app style is built from; hosts read its node and write shapes unchanged. */
export const DRAGON_STYLE_EXPORT_SCHEMA = 'dragon.native-style-export/1';

/** Dragon's export of a page whose states it factors into groups: the page's table, each group's, and their product. */
export const DRAGON_STYLE_EXPORT_SCHEMA_GROUPS = 'dragon.native-style-export/2';

type Json = unknown;

const fail = (reason: string): never => {
	throw new Error(reason);
};

type DragonNode = {
	readonly id: string;
	readonly writes: ReadonlyArray<Json>;
	readonly [field: string]: Json;
};

/** How far a build's layout plans reach when it asked Dragon for another reach than the phones' (a Mac window). */
export type PlanReach = {
	readonly densities: ReadonlyArray<number>;
	readonly widths: { readonly min: number; readonly max: number };
	readonly heights: { readonly min: number; readonly max: number };
};

type DragonTarget = {
	readonly backend: string;
	readonly viewport: { readonly width: number; readonly height: number };
	readonly dpr: number;
	/** Only when asked for: what a phone needs to lay the page out again at its own size. */
	readonly plan?: Json;
	/** Only with a plan of another reach than the phones'. */
	readonly planReach?: PlanReach;
	readonly readiness: Json;
	readonly states: ReadonlyArray<Json>;
	readonly initial: number;
	readonly assignments: ReadonlyArray<{
		readonly values: Json;
		readonly nodes: ReadonlyArray<DragonNode>;
		/** The colour Chrome paints behind the page (html's background, else body's, else white). */
		readonly canvas: Json;
		/** body's own background in its box, when html's is the canvas; null when body paints none. */
		readonly bodyBackground?: Json;
	}>;
	readonly next: Json;
	readonly bands?: Json;
	/**
	 * Only when an assignment has interaction states (:hover, :active, :focus): per assignment, Dragon's interaction runtime tables,
	 * the node each table index names, each state laid out like an assignment, what each state matches, each address inside a
	 * list row with its list, and with a plan each state's plan assignment (after the program's own, in level then state order).
	 */
	readonly interaction?: {
		readonly levels: ReadonlyArray<
			{ readonly states: DragonTarget['assignments'] } & { readonly [field: string]: Json }
		>;
	};
	/**
	 * Only in a factored export (DRAGON_STYLE_EXPORT_SCHEMA_GROUPS): each group's table, whose assignments hold only the nodes
	 * it owns, and the product a host steps through. Each table's interaction states are written once (`interaction.states`),
	 * each holding only what it changes, and its levels name them by index.
	 */
	readonly groups?: ReadonlyArray<DragonGroup>;
	readonly product?: Json;
};

type SlimState = {
	readonly nodes: ReadonlyArray<DragonNode>;
	readonly [field: string]: Json;
};

type DragonGroup = {
	readonly assignments: DragonTarget['assignments'];
	readonly interaction?: {
		readonly levels: ReadonlyArray<{ readonly [field: string]: Json }>;
		readonly states: ReadonlyArray<SlimState>;
		readonly matches: ReadonlyArray<Json>;
	};
	readonly [field: string]: Json;
};

/** A face by its `sha256:` id: `file` is in the Dragon checkout, or with `from: 'input'` beside the style input. */
export type StyleFont = { readonly id: string; readonly file: string; readonly from?: 'input' };

/** A system face Dragon measured at build time: its id, and per target how the host rebuilds the platform's own font. */
export type StyleSystemFont = { readonly id: string; readonly [target: string]: Json };

/** `dragon.native-style-export/1`, as Dragon's `markless:style-export` writes it for one page. */
export type DragonStyleExport = {
	readonly schema: string;
	readonly units: string;
	readonly compiler: string;
	readonly component: string;
	readonly warnings: ReadonlyArray<{ readonly code: string; readonly message: string }>;
	readonly fonts: ReadonlyArray<StyleFont>;
	/** Only when a text is drawn in a system face; nothing of it is bundled. */
	readonly systemFonts?: ReadonlyArray<StyleSystemFont>;
	readonly targets: Readonly<Record<string, DragonTarget>>;
	/** The numbers the page's styles read while the app runs, in the order Dragon's plan takes their values. */
	readonly slots?: ReadonlyArray<Json>;
};

/**
 * A Dragon export file read back: a target without groups writes each distinct node of its interaction states once
 * (`interactionNodes`), and each state's nodes as indices into it. Each state is given its nodes again, shared, not copied.
 */
export function readDragonStyleExport(bytes: Uint8Array): DragonStyleExport {
	const read = JSON.parse(new TextDecoder().decode(bytes)) as DragonStyleExport;
	const targets = Object.fromEntries(
		Object.entries(read.targets).map(([name, target]) => {
			const { interactionNodes: pool, ...rest } = target as DragonTarget & {
				readonly interactionNodes?: ReadonlyArray<DragonNode>;
			};
			if (pool === undefined) return [name, target];
			const node = (k: unknown, what: string): DragonNode =>
				(typeof k === 'number' ? pool[k] : undefined) ??
				fail(`${read.component}: the ${name} export's ${what} names node ${String(k)}, which interactionNodes has not`);
			const levels = (rest.interaction?.levels ?? []).map((level, i) => ({
				...level,
				states: level.states.map((state, k) => ({
					...state,
					nodes: (state.nodes as ReadonlyArray<unknown>).map((n) =>
						node(n, `assignment ${i} interaction state ${k}`),
					),
				})),
			}));
			return [name, { ...rest, interaction: { ...rest.interaction, levels } }];
		}),
	);
	return { ...read, targets };
}

type InternedNode = Omit<DragonNode, 'writes'> & { readonly writes: number };

type InternedAssignment = {
	readonly values: Json;
	/** Each node an index into the target's `nodes`: an interaction state repeats most of its assignment's nodes unchanged. */
	readonly nodes: ReadonlyArray<number>;
	readonly canvas: Json;
	readonly bodyBackground?: Json;
};

/** A slim interaction state: only the fields it does not share with its assignment, its nodes indices into `nodes`. */
type InternedState = { readonly nodes: ReadonlyArray<number>; readonly [field: string]: Json };

/** A factored table (the page's or a group's): its assignments interned, its interaction states once each. */
type InternedTable = {
	readonly assignments: ReadonlyArray<InternedAssignment>;
	readonly interaction?: {
		readonly levels: ReadonlyArray<{ readonly [field: string]: Json }>;
		readonly states: ReadonlyArray<InternedState>;
		readonly matches: ReadonlyArray<Json>;
	};
	readonly [field: string]: Json;
};

/** A factored table's interaction level as hosts read it: its states and their plan entries; the product's pool carries the rest. */
function factoredLevel(level: { readonly [field: string]: Json }): { readonly [field: string]: Json } {
	return { states: level['states']!, ...(level['planAssignments'] === undefined ? {} : { planAssignments: level['planAssignments'] }) };
}

type InternedTarget = Omit<DragonTarget, 'backend' | 'viewport' | 'dpr' | 'planReach' | 'assignments' | 'interaction' | 'groups'> & {
	readonly assignments: ReadonlyArray<InternedAssignment>;
	readonly interaction?: {
		readonly levels: ReadonlyArray<
			{ readonly states: ReadonlyArray<InternedAssignment> } & { readonly [field: string]: Json }
		>;
	};
	readonly groups?: ReadonlyArray<InternedTable>;
};

/** A page's styles inside the app file: Dragon's target fields, each node's `writes` an index into the target's `writes`. */
export type NativeAppStyleRoute = InternedTarget & {
	readonly pattern: string;
	readonly component: string;
	readonly compiler: string;
	/** The page export's `slots`, when its styles read numbers that follow state. */
	readonly slots?: ReadonlyArray<Json>;
	/** Every face the page and its sheets name (`fonts` and `systemFonts` ids), which a phone opens for shaping when it opens the page. */
	readonly faces?: ReadonlyArray<string>;
	/**
	 * Each system sheet's content, laid out as its own document at every resting height it takes (`snapPoint`), in the
	 * content area measured for it (`viewport`); its writes share the target's lists with the page's.
	 */
	readonly sheets?: ReadonlyArray<{
		readonly node: string;
		readonly heights: ReadonlyArray<
			InternedTarget & {
				readonly snapPoint: number;
				readonly viewport: DragonTarget['viewport'];
			}
		>;
	}>;
};

/** One styled page's Dragon exports: the page's, and each sheet's per resting height. */
export type NativeAppStylePage = {
	readonly pattern: string;
	readonly exported: DragonStyleExport;
	readonly sheets?: ReadonlyArray<{
		readonly node: string;
		readonly snapPoint: number;
		readonly exported: DragonStyleExport;
	}>;
};

export type NativeAppStyle = {
	readonly version: typeof NATIVE_APP_STYLE_VERSION;
	readonly units: string;
	readonly warnings: ReadonlyArray<{
		readonly pattern: string;
		readonly code: string;
		readonly message: string;
	}>;
	/** Each face by id, and where its file was at build time; the hosts load a face by its id. */
	readonly fonts: ReadonlyArray<{ readonly id: string; readonly file: string }>;
	/** Each system face the pages name, once by id, as Dragon's exports give it. */
	readonly systemFonts?: ReadonlyArray<StyleSystemFont>;
	readonly targets: Readonly<
		Record<
			string,
			{
				readonly backend: string;
				readonly viewport: DragonTarget['viewport'];
				readonly dpr: number;
				/** Only when the pages' plans reach another device than a phone: every page's plans reach it. */
				readonly planReach?: PlanReach;
				/** Every distinct list of lowered writes in the app, once: a component styled alike on two pages shares its lists. */
				readonly writes: ReadonlyArray<ReadonlyArray<Json>>;
				/** Every distinct node of every assignment and interaction state, once, its `writes` an index into `writes`. */
				readonly nodes: ReadonlyArray<InternedNode>;
				/** Only the routes with styles, in the app payload's route order. */
				readonly routes: ReadonlyArray<NativeAppStyleRoute>;
			}
		>
	>;
};

/**
 * One style file for the app. Frames stay per page (layout depends on where a component sits); the writes, which are the
 * component's look, are stored once per distinct list and named by index.
 */
export function nativeAppStyle(pages: ReadonlyArray<NativeAppStylePage>): NativeAppStyle {
	if (pages.length === 0) throw new Error('an app style needs at least one styled page');
	const first = pages[0]!.exported;
	const targets: Record<string, NativeAppStyle['targets'][string]> = {};
	const exports = pages.flatMap(({ pattern, exported, sheets }) => [
		{ pattern, exported },
		...(sheets ?? []).map((sheet) => ({
			pattern: `${pattern} ${sheet.node} at ${sheet.snapPoint}`,
			exported: sheet.exported,
		})),
	]);
	for (const { pattern, exported } of exports) {
		if (exported.schema !== DRAGON_STYLE_EXPORT_SCHEMA && exported.schema !== DRAGON_STYLE_EXPORT_SCHEMA_GROUPS)
			throw new Error(
				`${pattern}: style export is ${exported.schema}, not ${DRAGON_STYLE_EXPORT_SCHEMA} or ${DRAGON_STYLE_EXPORT_SCHEMA_GROUPS}`,
			);
		if (exported.units !== first.units)
			throw new Error(
				`${pattern}: style export units "${exported.units}" differ from "${first.units}"`,
			);
		const names = Object.keys(exported.targets).sort().join();
		if (names !== Object.keys(first.targets).sort().join())
			throw new Error(
				`${pattern}: style export targets ${names} differ from the other pages'`,
			);
	}
	for (const name of Object.keys(first.targets)) {
		const { backend, viewport, dpr, planReach } = first.targets[name]!;
		const reach = JSON.stringify(planReach);
		for (const { pattern, exported } of exports)
			if (exported.targets[name]!.plan !== undefined && JSON.stringify(exported.targets[name]!.planReach) !== reach)
				throw new Error(`${pattern}: the ${name} export's plan reaches another device than the other pages'`);
		const lists: Json[][] = [];
		const indexOf = new Map<string, number>();
		const intern = (writes: ReadonlyArray<Json>): number => {
			const key = JSON.stringify(writes);
			let index = indexOf.get(key);
			if (index === undefined) {
				index = lists.push([...writes]) - 1;
				indexOf.set(key, index);
			}
			return index;
		};
		const nodes: InternedNode[] = [];
		const nodeIndexOf = new Map<string, number>();
		const internNode = (node: DragonNode): number => {
			const entry = { ...node, writes: intern(node.writes) };
			const key = JSON.stringify(entry);
			let index = nodeIndexOf.get(key);
			if (index === undefined) {
				index = nodes.push(entry) - 1;
				nodeIndexOf.set(key, index);
			}
			return index;
		};
		const internedAssignment = (
			assignment: DragonTarget['assignments'][number],
			what: string,
		): InternedAssignment => ({
			values: assignment.values,
			canvas: assignment.canvas ?? fail(`${what} has no canvas`),
			...(assignment.bodyBackground === undefined
				? {}
				: { bodyBackground: assignment.bodyBackground }),
			nodes: assignment.nodes.map(internNode),
		});
		const internedState = (state: SlimState): InternedState => ({ ...state, nodes: state.nodes.map(internNode) });
		// A factored table: its levels name its states, which are written once each and hold only what they change.
		const internedTable = <T extends { readonly assignments: DragonTarget['assignments']; readonly interaction?: unknown }>(table: T, what: string): InternedTable => {
			const { assignments, interaction, ...rest } = table;
			const pooled = interaction as DragonGroup['interaction'];
			return {
				...(rest as Record<string, Json>),
				assignments: assignments.map((a, index) => ({
					...internedAssignment(a, `${what}'s assignment ${index}`),
					...(a['order' as keyof typeof a] === undefined ? {} : { order: a['order' as keyof typeof a] }),
				})),
				...(pooled === undefined
					? {}
					: { interaction: { levels: pooled.levels.map(factoredLevel), states: pooled.states.map(internedState), matches: pooled.matches } }),
			};
		};
		const interned = (target: DragonTarget, what: string): InternedTarget => {
			if (target.groups !== undefined) {
				const { backend: _b, viewport: _v, dpr: _d, planReach: _r, groups, ...page } = target;
				return {
					...(internedTable(page, what) as InternedTarget),
					groups: groups.map((g, k) => internedTable(g, `${what}'s group ${k}`)),
				};
			}
			const { backend: _b, viewport: _v, dpr: _d, planReach: _r, assignments, interaction, groups: _g, ...rest } = target;
			return {
				...rest,
				assignments: assignments.map((assignment, index) =>
					internedAssignment(assignment, `${what}'s assignment ${index}`),
				),
				...(interaction === undefined
					? {}
					: {
							interaction: {
								levels: interaction.levels.map((level, i) => ({
									...level,
									states: level.states.map((state, k) =>
										internedAssignment(state, `${what}'s assignment ${i} interaction state ${k}`),
									),
								})),
							},
						}),
			};
		};
		const routes = pages.map(({ pattern, exported, sheets }): NativeAppStyleRoute => {
			const target = exported.targets[name]!;
			if (
				target.backend !== backend ||
				target.dpr !== dpr ||
				target.viewport.width !== viewport.width ||
				target.viewport.height !== viewport.height
			)
				throw new Error(
					`${pattern}: the ${name} export was laid out for another device than the other pages'`,
				);
			const nodes = [...new Set((sheets ?? []).map((sheet) => sheet.node))];
			const faces = pageFaces(exported, sheets);
			return {
				pattern,
				component: exported.component,
				compiler: exported.compiler,
				...(exported.slots ? { slots: exported.slots } : {}),
				...(faces.length > 0 ? { faces } : {}),
				...interned(target, `${pattern}: the ${name} export`),
				...(nodes.length > 0
					? {
							sheets: nodes.map((node) => ({
								node,
								heights: sheets!
									.filter((sheet) => sheet.node === node)
									.map((sheet) => {
										const height = sheet.exported.targets[name]!;
										if (height.backend !== backend || height.dpr !== dpr)
											throw new Error(
												`${pattern}: ${node}'s ${name} export at ${sheet.snapPoint} was laid out for another device than the page's`,
											);
										return {
											snapPoint: sheet.snapPoint,
											viewport: height.viewport,
											...interned(
												height,
												`${pattern}: ${node}'s ${name} export at ${sheet.snapPoint}`,
											),
										};
									}),
							})),
						}
					: {}),
			};
		});
		targets[name] = { backend, viewport, dpr, ...(planReach === undefined ? {} : { planReach }), writes: lists, nodes, routes };
	}
	const systemFonts = appStyleSystemFonts(pages);
	return {
		version: NATIVE_APP_STYLE_VERSION,
		units: first.units,
		warnings: exports.flatMap(({ pattern, exported }) =>
			exported.warnings.map((warning) => ({ pattern, ...warning })),
		),
		fonts: appStyleFonts(pages).map(({ id, file }) => ({ id, file })),
		...(systemFonts.length > 0 ? { systemFonts } : {}),
		targets,
	};
}

/** A route of the index a phone reads at launch: its styles are in `file`, which the phone reads when it opens the route. */
export type NativeAppStyleRouteFile = { readonly pattern: string; readonly file: string };

/** A route's plan file (`plan`, the text) and the file Dragon's build reading of it goes to (`scan`). */
export type NativeAppStylePlanScan = { readonly plan: string; readonly scan: string };

/**
 * One phone's app style as the files it ships (`files`): the index (`index`), with the target's write lists and nodes and each
 * route naming its file, and each route's styles in its own file under `folder`, so a phone reads only the page it opens.
 * `scans`: each plan file and the scan file its route names, which Dragon writes from the plan file's text.
 * `matches`: never shipped. By route file, each interaction level's `matches` (what each state matches) for the harness.
 */
export function nativeAppStyleFiles(
	style: NativeAppStyle,
	platform: string,
	index: string,
	folder: string,
): {
	readonly files: Array<[string, Uint8Array]>;
	readonly scans: NativeAppStylePlanScan[];
	readonly matches: Array<[string, Uint8Array]>;
} {
	const target = style.targets[platform] ?? fail(`the app style has no ${platform} target`);
	const encode = (value: unknown) => new TextEncoder().encode(JSON.stringify(value));
	const files = target.routes.map(
		(route, k) =>
			[`${folder}/${k}.json`, route, `${folder}/${k}.states.json`, { plan: `${folder}/${k}.plan.json`, scan: `${folder}/${k}.plan.scan` }] as const,
	);
	const routes: NativeAppStyleRouteFile[] = files.map(([file, route]) => ({ pattern: route.pattern, file }));
	const scans: NativeAppStylePlanScan[] = [];
	return {
		files: [
			[index, encode({ ...style, targets: { [platform]: { ...target, routes } } })],
			...files.flatMap(([file, listed, statesFile, planFiles]): Array<[string, Uint8Array]> => {
				checkFactoredPlanEntries(listed);
				const route = productByArithmetic(withClippingEntries(listed, target));
				const split = routeStatesApart(route, statesFile);
				const planned = planApart(split?.route ?? route, planFiles, platform);
				if (planned) scans.push(planFiles);
				return [
					[file, encode(withoutMatches(planned?.route ?? split?.route ?? route))],
					...(split ? [[statesFile, split.states] as [string, Uint8Array]] : []),
					...(planned ? [[planFiles.plan, planned.plan] as [string, Uint8Array]] : []),
				];
			}),
		],
		scans,
		matches: files.flatMap(([file, listed]): Array<[string, Uint8Array]> =>
			listed.groups === undefined && listed.interaction !== undefined
				? [[file, encode(listed.interaction.levels.map((level) => level['matches'] ?? []))]]
				: [],
		),
	};
}

/** An interaction's levels, a factored table's pool and a product's pool without `matches`: only Dragon and the harness read it. */
function interactionWithoutMatches(interaction: Json): Json {
	if (typeof interaction !== 'object' || interaction === null || Array.isArray(interaction)) return interaction;
	const { matches: _, ...rest } = interaction as { readonly [field: string]: Json };
	const levelWithout = (level: Json): Json => {
		if (typeof level !== 'object' || level === null || Array.isArray(level)) return level;
		const { matches: __, ...kept } = level as { readonly [field: string]: Json };
		return kept;
	};
	return {
		...rest,
		...(Array.isArray(rest['levels']) ? { levels: rest['levels'].map(levelWithout) } : {}),
		...(Array.isArray(rest['pool']) ? { pool: rest['pool'].map(levelWithout) } : {}),
	};
}

/** A route as a phone ships it: no interaction carries `matches`, which no host reads. */
export function withoutMatches(route: NativeAppStyleRoute | RouteWithStatesApart): NativeAppStyleRoute {
	const product = (route as { readonly product?: Json }).product;
	return {
		...route,
		...(route.interaction === undefined ? {} : { interaction: interactionWithoutMatches(route.interaction) }),
		...(route.groups === undefined
			? {}
			: { groups: route.groups.map((group) => (group.interaction === undefined ? group : { ...group, interaction: interactionWithoutMatches(group.interaction) })) }),
		...(typeof product === 'object' && product !== null && 'interaction' in product
			? { product: { ...product, interaction: interactionWithoutMatches((product as { readonly interaction: Json }).interaction) } }
			: {}),
	} as NativeAppStyleRoute;
}

type Product = {
	readonly states: ReadonlyArray<{ readonly key: string; readonly domain: ReadonlyArray<Json> }>;
	readonly initial: number;
	readonly assignments: ReadonlyArray<ReadonlyArray<number>>;
	readonly next: ReadonlyArray<ReadonlyArray<ReadonlyArray<number>>>;
	readonly rootPaint: number;
	readonly interaction?: { readonly levels: ReadonlyArray<number>; readonly [field: string]: Json };
	readonly [field: string]: Json;
};

/**
 * Fails unless every entry a factored page's combinations show is laid out from a plan entry its plan has: each table's entry,
 * and each interaction state of it that the combination's level shows. Made where the file is written, so a phone checks only
 * the combination it reads.
 */
export function checkFactoredPlanEntries(route: NativeAppStyleRoute): void {
	type Level = { readonly states?: ReadonlyArray<number>; readonly planAssignments?: ReadonlyArray<number> };
	type Table = { readonly assignments: ReadonlyArray<Json>; readonly interaction?: { readonly levels: ReadonlyArray<Level> } };
	const page = route as Table & {
		readonly groups?: ReadonlyArray<Table>;
		readonly plan?: DragonPlan;
		readonly product?: Product & { readonly interaction?: { readonly levels: ReadonlyArray<number>; readonly pool: ReadonlyArray<{ readonly states: ReadonlyArray<ReadonlyArray<number>> }> } };
	};
	const { groups, plan, product } = page;
	if (groups === undefined || plan === undefined || product === undefined) return;
	const count = (plan.assignments ?? fail(`${route.pattern}: a factored page's plan has no entries`)).length;
	const tables = [page, ...groups];
	const firsts = [0, ...(plan.groups ?? []).map((group) => group.first)];
	const planOf = (k: number, e: number, s: number): number =>
		s < 0 ? firsts[k]! + e : (tables[k]!.interaction?.levels[e]?.planAssignments?.[s] ?? -1);
	const checked = new Set<string>();
	product.assignments.forEach((tuple, a) => {
		const p = product.interaction?.levels[a] ?? -1;
		tuple.forEach((e, k) => {
			const slot = `${k} ${e} ${p}`;
			if (checked.has(slot)) return;
			checked.add(slot);
			const shown = p < 0 ? [] : (product.interaction?.pool[p]?.states ?? fail(`${route.pattern}: combination ${a} names interaction level ${p}, which the product has not`)).map((states) => states[k]!);
			for (const s of [-1, ...shown]) {
				const entry = planOf(k, e, s);
				if (!(entry >= 0 && entry < count)) fail(`${route.pattern}: table ${k}'s entry ${e} is laid out from plan entry ${entry}, which the plan does not have`);
			}
		});
	});
}

/**
 * A factored page's product written as arithmetic, when it is: its combinations are every combination of its states' values,
 * numbered as a mixed-radix number (the first state's value the most significant digit), so the combination a state change
 * reaches is computed; and each table's entry is looked up from the values of the states it depends on (`tables[k].states`,
 * then `entries` by those values as a mixed-radix number). `assignments` and `next` are left out and every list by
 * combination is renumbered. A product that is not arithmetic, or that carries animator tables naming its combinations, is
 * returned as it is.
 */
export function productByArithmetic(route: NativeAppStyleRoute): NativeAppStyleRoute {
	const product = (route as { readonly product?: Product }).product;
	if (route.groups === undefined || product === undefined || 'anim' in route) return route;
	const { states, assignments: tuples, next } = product;
	const radix = states.map((state) => state.domain.length);
	const count = radix.reduce((n, r) => n * r, 1);
	if (tuples.length !== count || next.length !== count) return route;
	const stride = radix.map((_, s) => radix.slice(s + 1).reduce((n, r) => n * r, 1));
	const tables = [route, ...route.groups];
	const owned = route.groups.map((group) => group['groupStates'] as ReadonlyArray<string>);
	const text = (value: Json) => JSON.stringify(value);
	const digitsOf = (a: number): number[] => {
		const tuple = tuples[a]!;
		const values: Record<string, Json> = { ...(tables[0]!.assignments[tuple[0]!]!.values as Record<string, Json>) };
		owned.forEach((keys, g) => {
			const own = tables[g + 1]!.assignments[tuple[g + 1]!]!.values as Record<string, Json>;
			for (const key of keys) if (key in own) values[key] = own[key]!;
		});
		return states.map((state) => state.domain.findIndex((value) => text(value) === text(values[state.key]!)));
	};
	const numbered = tuples.map((_, a) => {
		const digits = digitsOf(a);
		return digits.some((d) => d < 0) ? -1 : digits.reduce((n, d, s) => n + d * stride[s]!, 0);
	});
	if (new Set(numbered).size !== count || numbered.includes(-1)) return route;
	// Every transition sets one state's value and keeps the others.
	for (let a = 0; a < count; a++)
		for (let s = 0; s < states.length; s++)
			for (let v = 0; v < radix[s]!; v++) {
				const reached = next[a]![s]![v]!;
				const digit = Math.floor(numbered[a]! / stride[s]!) % radix[s]!;
				if (reached < 0 || numbered[reached] !== numbered[a]! + (v - digit) * stride[s]!) return route;
			}
	const old = Array.from<number>({ length: count });
	numbered.forEach((n, a) => (old[n] = a));
	// Each table's entry depends on the states whose change ever changes it, and on nothing else.
	const lookups = tables.map((_, k) => {
		const keys = states.flatMap((_, s) => (tuples.some((tuple, a) => next[a]![s]!.some((b) => tuples[b]![k] !== tuple[k])) ? [s] : []));
		const keyRadix = keys.map((s) => radix[s]!);
		const size = keyRadix.reduce((n, r) => n * r, 1);
		const entries = Array.from({ length: size }, () => -1);
		for (let n = 0; n < count; n++) {
			const key = keys.reduce((m, s, i) => m * keyRadix[i]! + (Math.floor(n / stride[s]!) % radix[s]!), 0);
			const entry = tuples[old[n]!]![k]!;
			if (entries[key] !== -1 && entries[key] !== entry) return undefined;
			entries[key] = entry;
		}
		return { states: keys, entries };
	});
	if (lookups.some((lookup) => lookup === undefined)) return route;
	const { assignments: _assignments, next: _next, ...kept } = product;
	return {
		...route,
		product: {
			...kept,
			initial: numbered[product.initial]!,
			tables: lookups,
			...(product.interaction ? { interaction: { ...product.interaction, levels: old.map((a) => product.interaction!.levels[a]!) } } : {}),
		},
	} as NativeAppStyleRoute;
}

/**
 * The route with `clipping`: its entries (the assignments, then every interaction state in level order) holding a box with a
 * padding-box clip, the only entries a phone reads to find which boxes clip their children past their borders.
 */
export function withClippingEntries(
	route: NativeAppStyleRoute,
	target: { readonly writes: ReadonlyArray<ReadonlyArray<Json>>; readonly nodes: ReadonlyArray<InternedNode> },
): NativeAppStyleRoute {
	if (route.groups !== undefined) return route;
	const clips = target.writes.map((list) =>
		list.some((write) => (write as { readonly kind?: unknown }).kind === 'padding-box-clip'),
	);
	const entries = [...route.assignments, ...(route.interaction?.levels ?? []).flatMap((level) => level.states)];
	const clipping = entries.flatMap((entry, k) =>
		entry.nodes.some((n) => clips[(target.nodes[n] ?? fail(`node ${n} is not in the app's nodes`)).writes]) ? [k] : [],
	);
	return { ...route, clipping } as NativeAppStyleRoute;
}

/** A route whose levels keep only how many states they have; `states` says where each one is. */
type RouteWithStatesApart = Omit<NativeAppStyleRoute, 'interaction'> & {
	readonly interaction: {
		readonly levels: ReadonlyArray<{ readonly states: number; readonly [field: string]: Json }>;
		readonly states: { readonly file: string; readonly offsets: ReadonlyArray<number> };
	};
};

/**
 * A route whose interaction states sit in their own file, back to back, each at its byte offset (`interaction.states`), so a
 * phone parses a state only when it first shows it; each level keeps its state count. A route whose states carry a page
 * scroll range keeps them inline, as the phone reads every entry's range when it opens the route.
 */
export function routeStatesApart(
	route: NativeAppStyleRoute,
	file: string,
): { readonly route: RouteWithStatesApart; readonly states: Uint8Array } | undefined {
	// A factored page's levels name its tables' states, which its tables hold.
	if (route.groups !== undefined) return undefined;
	const levels = route.interaction?.levels;
	if (levels === undefined || levels.every((level) => level.states.length === 0)) return undefined;
	if (levels.some((level) => level.states.some((state) => 'pageScroll' in state))) return undefined;
	const texts = levels.flatMap((level) => level.states.map((state) => new TextEncoder().encode(JSON.stringify(state))));
	const offsets = [0];
	for (const text of texts) offsets.push(offsets.at(-1)! + text.length);
	const states = new Uint8Array(offsets.at(-1)!);
	texts.forEach((text, k) => states.set(text, offsets[k]!));
	return {
		route: {
			...route,
			interaction: {
				levels: levels.map((level) => ({ ...level, states: level.states.length })),
				states: { file, offsets },
			},
		},
		states,
	};
}

/** The plan layout box kinds whose texts and boxes each phone parents to their block container, as they get no border box. */
const INLINE_PLAN_KINDS: Readonly<Record<string, ReadonlyArray<string>>> = { ios: ['inline'], android: ['inline', 'br'] };

type PlanBox = { readonly kind: string; readonly id: string; readonly children?: ReadonlyArray<PlanBox> };

type DragonPlan = {
	readonly version: string;
	readonly assignments?: ReadonlyArray<{ readonly variant?: number; readonly [field: string]: Json }>;
	readonly variants?: ReadonlyArray<{ readonly root: PlanBox }>;
	readonly groups?: ReadonlyArray<{ readonly first: number; readonly owned: Json; readonly nodes: Json }>;
	readonly [field: string]: Json;
};

/**
 * The plan with each distinct layout variant once, its entries naming the first of their variant's copies. Dragon reads a
 * variant only through an entry's `variant`, so a copy lays out as the variant it copies.
 */
export function distinctVariants(plan: DragonPlan): DragonPlan {
	const { variants, assignments } = plan;
	if (variants === undefined || assignments === undefined) return plan;
	const first = new Map<string, number>();
	const kept: Array<{ readonly root: PlanBox }> = [];
	const to = variants.map((variant) => {
		const text = JSON.stringify(variant);
		const at = first.get(text);
		if (at !== undefined) return at;
		first.set(text, kept.length);
		kept.push(variant);
		return kept.length - 1;
	});
	if (kept.length === variants.length) return plan;
	return {
		...plan,
		variants: kept,
		assignments: assignments.map((entry, k) => {
			const variant = entry.variant ?? fail(`plan entry ${k} names no variant`);
			return { ...entry, variant: to[variant] ?? fail(`plan entry ${k} names variant ${variant} of ${variants.length}`) };
		}),
	};
}

/**
 * A route whose Dragon plan sits in its own file as the text Dragon's layout is sent once, so a phone reads it without parsing
 * it, each distinct layout variant written once. The route's `plan` keeps what the phone reads of it: `version`, `file`, `scan`, the
 * byte range of the plan's entry list (`assignments`) and of each entry (`entries`, start and end), the inline boxes of each
 * variant's layout tree
 * (`inlineBoxes`, by `entryVariants`), and a factored page's groups' `first` and `owned`. A factored page's plan file holds its
 * groups as the phone sends them: each group's entries the one after the page's. `scan` names the file holding Dragon's build
 * reading of the plan file. A factored page with animator tables, which read the plan as Dragon wrote it, keeps its plan inline.
 */
export function planApart(
	route: NativeAppStyleRoute | RouteWithStatesApart,
	{ plan: file, scan }: NativeAppStylePlanScan,
	platform: string,
): { readonly route: NativeAppStyleRoute; readonly plan: Uint8Array } | undefined {
	const written = (route as { readonly plan?: DragonPlan }).plan;
	const factored = route.groups !== undefined;
	if (written === undefined || (factored && 'anim' in route)) return undefined;
	const plan = distinctVariants(written);
	const kinds = INLINE_PLAN_KINDS[platform] ?? fail(`no phone reads ${platform} plans`);
	const { assignments, groups, ...rest } = plan;
	const bytes: Uint8Array[] = [];
	let at = 0;
	const write = (text: string) => {
		const b = new TextEncoder().encode(text);
		bytes.push(b);
		at += b.length;
	};
	const head = JSON.stringify(factored ? rest : { ...rest, ...(groups === undefined ? {} : { groups }) });
	const entries: number[] = [];
	let list: [number, number] | undefined;
	if (assignments === undefined) write(head);
	else {
		write(`${head.slice(0, -1)}${head.length > 2 ? ',' : ''}"assignments":[`);
		const start = at;
		assignments.forEach((entry, k) => {
			if (k > 0) write(',');
			entries.push(at);
			write(JSON.stringify(entry));
			entries.push(at);
		});
		list = [start, at];
		const sent = factored
			? `,"groups":[${(groups ?? fail(`${route.pattern}: a factored page's plan has no groups`))
					.map((g, k) => `{"first":${k + 1},"count":1,"owned":${JSON.stringify(g.owned)},"nodes":${JSON.stringify(g.nodes)}}`)
					.join(',')}]`
			: '';
		write(`]${sent}}`);
	}
	const text = new Uint8Array(at);
	bytes.reduce((offset, b) => (text.set(b, offset), offset + b.length), 0);
	const collect = (box: PlanBox, into: string[]): string[] => {
		if (kinds.includes(box.kind)) into.push(box.id);
		for (const child of box.children ?? []) collect(child, into);
		return into;
	};
	const inline =
		plan.variants === undefined || assignments === undefined
			? {}
			: {
					inlineBoxes: plan.variants.map((variant) => collect(variant.root, [])),
					entryVariants: assignments.map(
						(entry, k) => entry.variant ?? fail(`${route.pattern}: plan entry ${k} names no variant`),
					),
				};
	const stub = {
		version: plan.version,
		file,
		scan,
		...(list === undefined ? {} : { assignments: list, entries }),
		...inline,
		...(factored ? { groups: (groups ?? []).map((g) => ({ first: g.first, owned: g.owned })) } : {}),
	};
	return { route: { ...route, plan: stub } as NativeAppStyleRoute, plan: text };
}

/** The font an entry rebuilds: a Core Text cascade face is its PostScript name, whichever base and text found it. */
function rebuilt(face: StyleSystemFont): string {
	const inner = (face["ios"] as { readonly face?: { readonly kind?: unknown; readonly postScriptName?: unknown } } | undefined)?.face;
	if (inner?.kind !== "cascade") return JSON.stringify(face);
	return JSON.stringify({ ...face, ios: { face: { kind: "cascade", postScriptName: inner.postScriptName } } });
}

/** The id of every face one page's export and its sheets' exports name, once each, sorted. */
function pageFaces(exported: DragonStyleExport, sheets: NativeAppStylePage['sheets']): string[] {
	const ids = new Set<string>();
	for (const e of [exported, ...(sheets ?? []).map((sheet) => sheet.exported)])
		for (const face of [...e.fonts, ...(e.systemFonts ?? [])]) ids.add(face.id);
	return [...ids].sort();
}

/** Every system face the pages' exports name, once each by id; two exports that rebuild one id differently are an error. */
export function appStyleSystemFonts(pages: ReadonlyArray<NativeAppStylePage>): StyleSystemFont[] {
	const faces = new Map<string, StyleSystemFont>();
	for (const { exported, sheets } of pages)
		for (const face of [exported, ...(sheets ?? []).map((sheet) => sheet.exported)].flatMap(
			(e) => e.systemFonts ?? [],
		)) {
			const seen = faces.get(face.id);
			if (seen !== undefined && rebuilt(seen) !== rebuilt(face))
				throw new Error(`system face ${face.id} is rebuilt two ways`);
			if (seen === undefined) faces.set(face.id, face);
		}
	return [...faces.values()].sort((a, b) => (a.id < b.id ? -1 : 1));
}

/** Every face the pages' exports name, once each by id, with where its file is. */
export function appStyleFonts(pages: ReadonlyArray<NativeAppStylePage>): StyleFont[] {
	const fonts = new Map<string, StyleFont>();
	for (const { exported, sheets } of pages)
		for (const font of [exported, ...(sheets ?? []).map((sheet) => sheet.exported)].flatMap(
			(e) => e.fonts,
		)) {
			// The id is the file's sha256, so a face decoded beside each page's input is one face.
			const seen = fonts.get(font.id);
			if (seen !== undefined && seen.from !== font.from)
				throw new Error(`font ${font.id} names two files`);
			if (seen === undefined) fonts.set(font.id, font);
		}
	return [...fonts.values()].sort((a, b) => (a.id < b.id ? -1 : 1));
}

/** Bytes of the app style beside the per-page (and per-sheet-height) exports it replaces, both as compact JSON. */
export function nativeAppStyleSize(
	pages: ReadonlyArray<NativeAppStylePage>,
	style: NativeAppStyle,
) {
	const bytes = (value: unknown) => new TextEncoder().encode(JSON.stringify(value)).length;
	const exports = pages.flatMap(({ pattern, exported, sheets }) => [
		[pattern, exported] as const,
		...(sheets ?? []).map(
			(sheet) => [`${pattern} ${sheet.node} at ${sheet.snapPoint}`, sheet.exported] as const,
		),
	]);
	const references = (target: InternedTarget) =>
		target.assignments.reduce((n, assignment) => n + assignment.nodes.length, 0);
	return {
		perPage: Object.fromEntries(exports.map(([name, exported]) => [name, bytes(exported)])),
		perPageTotal: exports.reduce((sum, [, exported]) => sum + bytes(exported), 0),
		app: bytes(style),
		targets: Object.fromEntries(
			Object.entries(style.targets).map(([name, target]) => [
				name,
				{
					writeLists: target.writes.length,
					writeListReferences: target.routes.reduce(
						(sum, route) =>
							sum +
							references(route) +
							(route.sheets ?? []).reduce(
								(n, sheet) =>
									n +
									sheet.heights.reduce((m, height) => m + references(height), 0),
								0,
							),
						0,
					),
				},
			]),
		),
	};
}
