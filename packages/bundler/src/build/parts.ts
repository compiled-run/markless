// Parts of an app (specs/framework/17-parts.md): each module the app loads with import(), the steps that load it, its files, and what it waits on.
import { symbolVirtualModuleSourceFile } from '../source-module.ts';
import { normalizeVirtualId } from '../virtual-ids.ts';
import { isAppModule } from './byte-attribution.ts';
import {
	isAuthoredLazyImport,
	type InteractionConsumer,
	type InteractionConsumerKind,
	type RouteInteractionClosures,
} from './interaction-closures.ts';

/** Module meta key under which a compiled step records the parts its code loads. */
export const PARTS_META = 'markless:parts';

export const HIDDEN_WAIT_CODE = 'MARKLESS_PART_HIDDEN_WAIT';

/** An `import()` some code runs: the module it loads, where it is written, and whether that code waits for it. */
export type PartLoad = {
	/** The module the `import()` loads: the part. */
	readonly part: string;
	readonly specifier: string;
	/** The module the `import()` is written in. */
	readonly importer: string;
	readonly line?: number;
	readonly awaited?: true;
	/** Exports of the part whose own value the code waits for. */
	readonly awaitedReads?: readonly string[];
	/** The `import()` runs only in a function the code hands on (a listener, a timer, another promise's `.then`). */
	readonly later?: true;
};

/** An `import()` whose module name is built at run time: the build cannot say what it loads. */
export type UnnamedLoad = { readonly importer: string; readonly line?: number };

export type PartFacts = {
	/** The modules the part's static imports reach. */
	readonly modules: readonly string[];
	/** The file modules among them. */
	readonly files: readonly string[];
	/** The `import()`s the part's own code runs. */
	readonly loads: readonly PartLoad[];
	readonly unnamed: readonly UnnamedLoad[];
};

/** Recorded on a compiled step's module: the parts its own code loads, and the facts of every part reachable from them. */
export type StepParts = {
	readonly loads: readonly PartLoad[];
	readonly parts: Readonly<Record<string, PartFacts>>;
	readonly unnamed: readonly UnnamedLoad[];
};

/** A step on a route that loads a part. */
export type PartLoader = {
	readonly route: string;
	readonly step: string;
	readonly kind: InteractionConsumerKind;
	/** The step's place in its route's list. */
	readonly order: number;
	/** The parts between the step and this one: empty when the step's own code loads it. */
	readonly through: readonly string[];
	/** The step's own run never loads it: only code it hands on to run at a moment of its own does. */
	readonly later?: true;
};

/** A compiled step: the module of one symbol (a handler, an attach, an async step's runner) or a group of them. */
export function isStepModule(id: string): boolean {
	return symbolVirtualModuleSourceFile(normalizeVirtualId(id)) !== null;
}

/** An `import()` the app wrote, in its own code or a compiled step, of a module it loads on demand: a part. */
export function isPartImport(root: string, importer: string, target: string): boolean {
	return (
		(isStepModule(importer) || isAppModule(importer, root)) &&
		!target.includes('?') &&
		isAuthoredLazyImport(target)
	);
}

/** Every part reachable from any step, by module id. */
export function partsOf(steps: Iterable<StepParts>): Map<string, PartFacts> {
	const parts = new Map<string, PartFacts>();
	for (const step of steps)
		for (const [id, facts] of Object.entries(step.parts)) if (!parts.has(id)) parts.set(id, facts);
	return parts;
}

/**
 * Per part: the steps that load it on each route, directly or through the parts they load. A step module the route's
 * boot already holds is credited to boot alone, and the client render, which loads every symbol of a page on demand
 * without running it, loads none.
 */
export function partLoaders(
	closures: readonly RouteInteractionClosures[],
	steps: ReadonlyMap<string, StepParts>,
	parts: ReadonlyMap<string, PartFacts>,
): Map<string, PartLoader[]> {
	const loaders = new Map<string, PartLoader[]>();
	if (steps.size === 0) return loaders;
	const has = memberships();
	for (const route of closures) {
		const boot = route.consumers.find((consumer) => consumer.kind === 'boot');
		route.consumers.forEach((consumer, order) => {
			if (consumer.kind === 'render') return;
			for (const [id, step] of steps) {
				if (!has(consumer, id)) continue;
				if (consumer.kind !== 'boot' && boot && has(boot, id)) continue;
				const loader = { route: route.route, step: consumer.key, kind: consumer.kind, order };
				walkParts(step.loads, parts, (part, through, later) =>
					addLoader(loaders, part, { ...loader, through, ...(later ? { later } : {}) }),
				);
			}
		});
	}
	return loaders;
}

// Nearest parts first. The parts the step's own run loads are walked first; a part only a later load leads to is later.
function walkParts(
	loads: readonly PartLoad[],
	parts: ReadonlyMap<string, PartFacts>,
	visit: (part: string, through: readonly string[], later: true | undefined) => void,
) {
	const credited = new Set<string>();
	const walk = (onRun: boolean) => {
		const follows = (load: PartLoad) => !onRun || !load.later;
		const seen = new Set<string>();
		let wave = loads.filter(follows).map((load) => ({ part: load.part, through: [] as readonly string[] }));
		while (wave.length) {
			const next: typeof wave = [];
			for (const { part, through } of wave) {
				if (seen.has(part)) continue;
				seen.add(part);
				if (!credited.has(part)) visit(part, through, onRun ? undefined : true);
				credited.add(part);
				for (const load of parts.get(part)?.loads ?? [])
					if (follows(load)) next.push({ part: load.part, through: [...through, part] });
			}
			wave = next;
		}
	};
	walk(true);
	walk(false);
}

function addLoader(loaders: Map<string, PartLoader[]>, part: string, loader: PartLoader) {
	const known = loaders.get(part) ?? [];
	const same = known.findIndex(
		(other) => other.route === loader.route && other.step === loader.step,
	);
	if (same < 0) known.push(loader);
	else if (rank(loader) < rank(known[same]!)) known[same] = loader;
	loaders.set(part, known);
}

// A load on the step's own run comes before a later one, then the nearer one.
function rank(loader: PartLoader): number {
	return (loader.later ? 1 << 16 : 0) + loader.through.length;
}

function memberships() {
	const sets = new WeakMap<InteractionConsumer, ReadonlySet<string>>();
	return (consumer: InteractionConsumer, id: string) => {
		let set = sets.get(consumer);
		if (!set) sets.set(consumer, (set = new Set(consumer.modules)));
		return set.has(id);
	};
}

/** A file a step's own run reaches only through a part it loads: fetched at idle, after the files of nearer parts. */
export type PartFileUse = {
	readonly file: string;
	readonly route: string;
	readonly consumer: string;
	readonly kind: InteractionConsumerKind;
	readonly order: number;
	readonly part: string;
	/** How many parts lie between the step and the file: 1 when the step's own code loads its part. */
	readonly depth: number;
};

export function partFileUses(
	loaders: ReadonlyMap<string, readonly PartLoader[]>,
	parts: ReadonlyMap<string, PartFacts>,
): PartFileUse[] {
	const uses: PartFileUse[] = [];
	for (const [part, byStep] of loaders)
		for (const loader of byStep.filter((loader) => !loader.later))
			for (const file of parts.get(part)?.files ?? [])
				uses.push({
					file,
					route: loader.route,
					consumer: loader.step,
					kind: loader.kind,
					order: loader.order,
					part,
					depth: loader.through.length + 1,
				});
	return uses;
}

export type PartWaitDiagnostic = {
	readonly code: typeof HIDDEN_WAIT_CODE;
	readonly severity: 'warning';
	readonly message: string;
};

export type PartWait = {
	readonly part: string;
	/** Exports of that part the code waits for; empty when it waits for the module itself. */
	readonly values: readonly string[];
	readonly at: string;
	/** Set when a part the page's start runs waits, on that run, on a part no first step loads. */
	readonly diagnostic?: PartWaitDiagnostic;
};

export type PartsReport = {
	readonly version: 1;
	readonly parts: ReadonlyArray<{
		readonly part: string;
		readonly loadedBy: ReadonlyArray<{
			readonly route: string;
			readonly step: string;
			readonly kind: InteractionConsumerKind;
			readonly through?: readonly string[];
		}>;
		readonly modules: readonly string[];
		readonly files: ReadonlyArray<{ readonly file: string; readonly bytes?: number }>;
		readonly waitsOn: readonly PartWait[];
	}>;
	/** `import()`s of parts in code no step is known to run: their files load only when that code runs. */
	readonly unattributed: ReadonlyArray<{ readonly part: string; readonly importer: string }>;
	/** `import()`s whose module name is built at run time. */
	readonly unnamed: ReadonlyArray<{ readonly at: string }>;
};

export function partsReport(input: {
	readonly steps: ReadonlyMap<string, StepParts>;
	readonly parts: ReadonlyMap<string, PartFacts>;
	readonly loaders: ReadonlyMap<string, readonly PartLoader[]>;
	/** Every `import()` of a part in the client graph, as [importer, part]. */
	readonly imports: Iterable<readonly [string, string]>;
	readonly fileBytes: (id: string) => number | undefined;
	readonly display: (id: string) => string;
}): PartsReport | undefined {
	const { parts, loaders, display } = input;
	if (parts.size === 0) return undefined;
	const allLoads = [...input.steps.values()].flatMap((step) => step.loads);
	for (const facts of parts.values()) allLoads.push(...facts.loads);
	const specifierOf = loadingSpecifiers(allLoads, display);
	const entries = [...parts]
		.map(([part, facts]) => ({
			part: display(part),
			loadedBy: (loaders.get(part) ?? [])
				.map((loader) => ({
					route: loader.route,
					step: loader.step,
					kind: loader.kind,
					...(loader.through.length ? { through: loader.through.map(display) } : {}),
				}))
				.sort((a, b) => compare(`${a.route}\0${a.step}`, `${b.route}\0${b.step}`)),
			modules: facts.modules.map(display).sort(compare),
			files: facts.files
				.map((file) => {
					const bytes = input.fileBytes(file);
					return { file: display(file), ...(bytes === undefined ? {} : { bytes }) };
				})
				.sort((a, b) => compare(a.file, b.file)),
			waitsOn: facts.loads
				.filter((load) => load.awaited)
				.map((load) => partWait(part, load, loaders, specifierOf, display))
				.sort((a, b) => compare(`${a.part}\0${a.at}`, `${b.part}\0${b.at}`)),
		}))
		.sort((a, b) => compare(a.part, b.part));
	const loaded = new Set(allLoads.map((load) => `${load.importer}\0${load.part}`));
	const unattributed = [...input.imports]
		.filter(([importer, part]) => !loaded.has(`${importer}\0${part}`))
		.map(([importer, part]) => ({ part: display(part), importer: display(importer) }))
		.sort((a, b) => compare(`${a.importer}\0${a.part}`, `${b.importer}\0${b.part}`));
	const unnamed = [
		...[...input.steps.values()].flatMap((step) => step.unnamed),
		...[...parts.values()].flatMap((facts) => facts.unnamed),
	]
		.map((site) => ({ at: siteOf(site.importer, site.line, display) }))
		.filter((site, index, all) => all.findIndex((other) => other.at === site.at) === index)
		.sort((a, b) => compare(a.at, b.at));
	return { version: 1, parts: entries, unattributed, unnamed };
}

function partWait(
	waiting: string,
	load: PartLoad,
	loaders: ReadonlyMap<string, readonly PartLoader[]>,
	specifierOf: ReadonlyMap<string, string>,
	display: (id: string) => string,
): PartWait {
	const wait = {
		part: display(load.part),
		values: load.awaitedReads ?? [],
		at: siteOf(load.importer, load.line, display),
	};
	const route = load.later
		? undefined
		: routeWithHiddenWait(loaders.get(waiting) ?? [], loaders.get(load.part) ?? []);
	if (route === undefined) return wait;
	return {
		...wait,
		diagnostic: hiddenWait({
			waiting: specifierOf.get(waiting) ?? display(waiting),
			awaited: load.specifier,
			values: wait.values,
			at: wait.at,
			route,
		}),
	};
}

// A route whose start runs the waiting part, while no first step's own run loads the awaited part itself.
function routeWithHiddenWait(
	waiting: readonly PartLoader[],
	awaited: readonly PartLoader[],
): string | undefined {
	const starts = (loader: PartLoader) => loader.kind === 'boot' && !loader.later;
	const asked = new Set(
		awaited.filter((loader) => starts(loader) && loader.through.length === 0).map((loader) => loader.route),
	);
	return waiting
		.filter((loader) => starts(loader) && !asked.has(loader.route))
		.map((loader) => loader.route)
		.sort(compare)[0];
}

function hiddenWait(wait: {
	readonly waiting: string;
	readonly awaited: string;
	readonly values: readonly string[];
	readonly at: string;
	readonly route: string;
}): PartWaitDiagnostic {
	const what = wait.values.length
		? `${wait.values.map((value) => `\`${value}\``).join(', ')} from \`${wait.awaited}\``
		: `\`${wait.awaited}\``;
	return {
		code: HIDDEN_WAIT_CODE,
		severity: 'warning',
		message: `The part loaded by \`${wait.waiting}\` waits on ${what}, which no step before it needs (${wait.at}). ${wait.route} loads that part as it starts, so its start now also waits for \`${wait.awaited}\` to download and run. Load \`${wait.awaited}\` from the same step, or stop waiting on it there.`,
	};
}

// The specifier a part is loaded by, as written at the first place that loads it.
function loadingSpecifiers(loads: readonly PartLoad[], display: (id: string) => string) {
	const specifiers = new Map<string, string>();
	const ordered = [...loads].sort((a, b) =>
		compare(`${display(a.importer)}\0${a.specifier}`, `${display(b.importer)}\0${b.specifier}`),
	);
	for (const load of ordered) if (!specifiers.has(load.part)) specifiers.set(load.part, load.specifier);
	return specifiers;
}

function siteOf(importer: string, line: number | undefined, display: (id: string) => string) {
	return line === undefined ? display(importer) : `${display(importer)}:${line}`;
}

function compare(a: string, b: string) {
	return a < b ? -1 : a > b ? 1 : 0;
}
