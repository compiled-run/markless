import type {
	CallReachGraph,
	CallReachLoopTrips,
	CallReachMember,
	CallReachOptions,
	CallReachResult,
	CallReachStep,
	CallReachTarget,
	CallReachTripValue,
	CallReachWork,
	LinkUnfollowableReason,
	ModuleCallReach,
} from './call-reach-types.ts';
import { closureKey } from './call-reach-ast.ts';

type UnitRef = { readonly module: string; readonly unit: number };
type IndexedMember = { readonly module: string; readonly member: CallReachMember };
type Unfollowable = CallReachResult['unfollowable'][number];
type DynamicImportSite = CallReachResult['dynamicImports'][number];
type ReachStep = { readonly to: UnitRef; readonly now: boolean; readonly exact: boolean };
// Export names already looked up in each module during one lookup, so `export *` cycles end.
type ExportsSeen = Map<string, Set<string>>;

const TOP_LEVEL = 0;
// Members the engine calls without a call in the code: iteration, conversion and awaiting.
const IMPLICIT_MEMBERS = new Set(['next', 'return', 'throw', 'then', 'valueOf', 'toString', 'toJSON']);
const LONGEST_CHAIN = 64;

/**
 * Every function a call to `exportName` of `moduleId` can run, across the module graph and into dependency code, and
 * what those functions read of the host. A method or accessor is reached by its property name once its owner exists:
 * its class was constructed, or the code that made its object ran. A computed property name reaches every method and
 * accessor whose owner exists. What cannot be followed is reported, never assumed away. Several names link a call to
 * each of them from one evaluation of the module.
 */
export function linkCallReach(
	graph: CallReachGraph,
	moduleId: string,
	exportName: string | ReadonlyArray<string>,
	options: CallReachOptions = {},
): CallReachResult {
	return new CallReachLinker(graph, options).link(
		moduleId,
		typeof exportName === 'string' ? [exportName] : exportName,
	);
}

class CallReachLinker {
	readonly #graph: CallReachGraph;
	readonly #factsByModule = new Map<string, ModuleCallReach | undefined>();
	readonly #moduleOrder: string[] = [];
	readonly #refsByModule = new Map<string, UnitRef[]>();
	readonly #reachedFrom = new Map<UnitRef, UnitRef | null>();
	readonly #queue: UnitRef[] = [];
	readonly #constructed = new Set<UnitRef>();
	readonly #membersByName = new Map<string, IndexedMember[]>();
	readonly #membersByOwner = new Map<UnitRef, IndexedMember[]>();
	readonly #askedNames = new Set<string>();
	#anyMemberAsked = false;
	#indexMemberAsked = false;
	readonly #importTargets = new Map<string, Map<number, string | null>>();
	readonly #unfollowable: Unfollowable[] = [];
	readonly #dynamicImports: DynamicImportSite[] = [];
	readonly #dynamicImportUnits: UnitRef[] = [];
	readonly #followDynamicImports: boolean;
	readonly #args: readonly unknown[] | undefined;
	#start: UnitRef | null = null;

	constructor(graph: CallReachGraph, options: CallReachOptions) {
		this.#graph = graph;
		this.#followDynamicImports = options.dynamicImports !== 'boundary';
		this.#args = options.args;
	}

	link(moduleId: string, exportNames: ReadonlyArray<string>): CallReachResult {
		this.#evaluate(moduleId, null);
		const starts = exportNames.map((exportName) => this.#enterExport(moduleId, exportName));
		for (let next = 0; next < this.#queue.length; next++) this.#follow(this.#queue[next]!);
		this.#markDynamicImports([
			this.#ref(moduleId, TOP_LEVEL),
			...starts.filter((start): start is UnitRef => start !== null),
		]);
		// What one call makes anew, and the work it bounds, are facts of a single called export.
		this.#start = starts.length === 1 ? starts[0]! : null;
		return this.#result(this.#start);
	}

	#enterExport(moduleId: string, exportName: string): UnitRef | null {
		const start = this.#exportUnit(moduleId, exportName, new Map(), null);
		if (!start)
			this.#unfollowable.push({
				reason: 'missing-export',
				detail: exportName,
				offset: 0,
				module: moduleId,
				via: [],
			});
		else if (this.#unitFacts(start).kind === 'class') this.#construct(start, null);
		else this.#enter(start, null);
		return start;
	}

	#ref(module: string, unit: number): UnitRef {
		let refs = this.#refsByModule.get(module);
		if (!refs) this.#refsByModule.set(module, (refs = []));
		return (refs[unit] ??= { module, unit });
	}

	#unitFacts(ref: UnitRef) {
		return this.#factsByModule.get(ref.module)!.units[ref.unit]!;
	}

	#load(module: string): ModuleCallReach | undefined {
		if (this.#factsByModule.has(module)) return this.#factsByModule.get(module);
		const facts = this.#graph.moduleReach(module);
		this.#factsByModule.set(module, facts);
		this.#moduleOrder.push(module);
		if (!facts || facts.unparsed) {
			this.#unfollowable.push({ reason: 'unparsed-module', offset: 0, module, via: [] });
			return undefined;
		}
		for (const member of facts.members) this.#indexMember(module, member);
		return facts;
	}

	#indexMember(module: string, member: CallReachMember) {
		const entry = { module, member };
		const owner = this.#ownerRef(module, member);
		pushTo(this.#membersByName, member.name, entry);
		pushTo(this.#membersByOwner, owner, entry);
	}

	#ownerRef(module: string, member: CallReachMember): UnitRef {
		return 'class' in member.owner
			? this.#ref(module, member.owner.class)
			: this.#ref(module, member.owner.unit);
	}

	#ownerExists({ module, member }: IndexedMember): boolean {
		const owner = this.#ownerRef(module, member);
		return 'class' in member.owner
			? this.#constructed.has(owner)
			: this.#reachedFrom.has(owner);
	}

	#isAsked(name: string): boolean {
		if (this.#anyMemberAsked || this.#askedNames.has(name)) return true;
		return this.#indexMemberAsked && isIndexName(name);
	}

	#enterMember(entry: IndexedMember) {
		if (!this.#isAsked(entry.member.name) || !this.#ownerExists(entry)) return;
		this.#enter(
			this.#ref(entry.module, entry.member.unit),
			this.#ownerRef(entry.module, entry.member),
		);
	}

	#enter(ref: UnitRef, from: UnitRef | null) {
		if (this.#reachedFrom.has(ref)) return;
		this.#reachedFrom.set(ref, from);
		this.#queue.push(ref);
		this.#ownerAppeared(ref);
	}

	#ownerAppeared(owner: UnitRef) {
		for (const entry of this.#membersByOwner.get(owner) ?? []) this.#enterMember(entry);
	}

	#construct(ref: UnitRef, from: UnitRef | null) {
		if (this.#constructed.has(ref)) return;
		this.#constructed.add(ref);
		this.#enter(ref, from);
		this.#ownerAppeared(ref);
		const superClass = this.#unitFacts(ref).superClass;
		if (!superClass) return;
		const parent = this.#targetUnit(ref.module, superClass, ref);
		if (parent) this.#construct(parent, ref);
	}

	#askName(name: string) {
		if (this.#askedNames.has(name)) return;
		this.#askedNames.add(name);
		for (const entry of this.#membersByName.get(name) ?? []) this.#enterMember(entry);
	}

	#askAnyMember() {
		if (this.#anyMemberAsked) return;
		this.#anyMemberAsked = true;
		for (const entries of this.#membersByName.values())
			for (const entry of entries) this.#enterMember(entry);
	}

	#askIndexMember() {
		if (this.#indexMemberAsked) return;
		this.#indexMemberAsked = true;
		for (const [name, entries] of this.#membersByName) {
			if (isIndexName(name)) for (const entry of entries) this.#enterMember(entry);
		}
	}

	// Importing a module runs its top level, and the top level of everything it statically imports.
	#evaluate(module: string, from: UnitRef | null) {
		const top = this.#ref(module, TOP_LEVEL);
		if (this.#reachedFrom.has(top)) return;
		const facts = this.#load(module);
		if (!facts) return;
		this.#enter(top, from);
		facts.imports.forEach((record, index) => {
			if (record.dynamic) return;
			const target = this.#importTarget(module, index, from);
			if (target) this.#evaluate(target, top);
		});
	}

	#importTarget(module: string, index: number, from: UnitRef | null): string | null {
		let targets = this.#importTargets.get(module);
		if (!targets) this.#importTargets.set(module, (targets = new Map()));
		if (targets.has(index)) return targets.get(index)!;
		const specifier = this.#factsByModule.get(module)!.imports[index]!.specifier;
		const target = this.#graph.resolve(specifier, module);
		targets.set(index, target);
		if (target === null) this.#report('unresolved-import', module, from, specifier);
		return target;
	}

	#exportUnit(
		module: string,
		name: string,
		seen: ExportsSeen,
		from: UnitRef | null,
	): UnitRef | null {
		const names = seen.get(module) ?? new Set<string>();
		if (names.has(name)) return null;
		seen.set(module, names.add(name));
		const facts = this.#load(module);
		if (!facts) return null;
		const target = facts.exports[name];
		if (target) return this.#targetUnit(module, target, from, seen);
		for (const star of facts.starExports) {
			const next = this.#importTarget(module, star, from);
			if (!next) continue;
			this.#evaluate(next, from);
			const found = this.#exportUnit(next, name, seen, from);
			if (found) return found;
		}
		return null;
	}

	#targetUnit(
		module: string,
		target: CallReachTarget,
		from: UnitRef | null,
		seen: ExportsSeen = new Map(),
	): UnitRef | null {
		if ('unit' in target) return this.#ref(module, target.unit);
		const next = this.#importTarget(module, target.import, from);
		if (!next) return null;
		this.#evaluate(next, from);
		if (target.name === '*') return this.#load(next) ? this.#ref(next, TOP_LEVEL) : null;
		const found = this.#exportUnit(next, target.name, seen, from);
		if (!found) this.#report('missing-export', next, from, target.name);
		return found;
	}

	#follow(current: UnitRef) {
		const facts = this.#factsByModule.get(current.module)!;
		const unit = facts.units[current.unit]!;
		for (const name of unit.members) this.#askName(name);
		if (unit.anyMember) this.#askAnyMember();
		if (unit.indexMember) this.#askIndexMember();
		facts.imports.forEach((record, index) => {
			if (!record.dynamic || record.unit !== current.unit) return;
			const target = this.#importTarget(current.module, index, current);
			this.#dynamicImports.push({
				specifier: record.specifier,
				target,
				offset: record.offset ?? 0,
				...record.use,
				module: current.module,
				via: this.#via(current),
			});
			this.#dynamicImportUnits.push(current);
			if (target && this.#followDynamicImports) this.#evaluate(target, current);
		});
		for (const use of unit.uses) {
			const target = this.#targetUnit(current.module, use.target, current);
			if (!target) continue;
			if (this.#unitFacts(target).kind !== 'class') this.#enter(target, current);
			else if (use.how !== 'member') this.#construct(target, current);
			else if (use.member === '(static initialiser)') this.#enter(target, current);
		}
	}

	// An imported value its own module can change after it loads.
	#changingImport(module: string, target: CallReachTarget, depth = 0): string | null {
		if (!('import' in target) || target.name === '*' || depth > LONGEST_CHAIN) return null;
		const next = this.#importTargets.get(module)?.get(target.import);
		const facts = next ? this.#factsByModule.get(next) : undefined;
		if (!next || !facts) return null;
		if (facts.changingExports.includes(target.name)) return target.name;
		const own = facts.exports[target.name];
		if (own) return this.#changingImport(next, own, depth + 1) && target.name;
		for (const star of facts.starExports)
			if (this.#changingImport(next, { import: star, name: target.name }, depth + 1)) return target.name;
		return null;
	}

	// An `import()` the call reaches only by guessing a property name, or only in code handed on to run later, says so.
	#markDynamicImports(starts: readonly UnitRef[]) {
		if (this.#dynamicImports.length === 0) return;
		const exact = this.#spread(starts, (step) => step.exact);
		const now = this.#spread(starts, (step) => step.exact && step.now);
		this.#dynamicImports.forEach((site, index) => {
			const unit = this.#dynamicImportUnits[index]!;
			if (!exact.has(unit)) this.#dynamicImports[index] = { ...site, throughComputedName: true };
			else if (!now.has(unit)) this.#dynamicImports[index] = { ...site, later: true };
		});
	}

	// The reached units `starts` lead to through steps `takes` accepts.
	#spread(starts: readonly UnitRef[], takes: (step: ReachStep) => boolean): Set<UnitRef> {
		const reached = new Set<UnitRef>();
		const queue = starts.filter((start) => this.#reachedFrom.has(start));
		for (const start of queue) reached.add(start);
		for (let next = 0; next < queue.length; next++)
			for (const step of this.#steps(queue[next]!))
				if (!reached.has(step.to) && this.#reachedFrom.has(step.to) && takes(step)) {
					reached.add(step.to);
					queue.push(step.to);
				}
		return reached;
	}

	// Where running a unit leads: what it evaluates, calls, constructs or hands on, and the members its property names
	// reach. `now` holds for a step taken during the unit's own run; `exact` for one that guesses no property name.
	#steps(ref: UnitRef): ReachStep[] {
		const facts = this.#factsByModule.get(ref.module)!;
		const unit = facts.units[ref.unit]!;
		const steps: ReachStep[] = [];
		const take = (to: UnitRef | null, now = true, exact = true) => {
			if (to) steps.push({ to, now, exact });
		};
		facts.imports.forEach((record, index) => {
			const evaluated = record.dynamic
				? record.unit === ref.unit && this.#followDynamicImports
				: ref.unit === TOP_LEVEL;
			if (!evaluated) return;
			const target = this.#importTargets.get(ref.module)?.get(index);
			if (target && this.#factsByModule.get(target)) take(this.#ref(target, TOP_LEVEL));
		});
		for (const use of unit.uses)
			take(
				this.#targetUnit(ref.module, use.target, ref),
				use.how !== 'escape' || !!use.now || !!use.perElement,
			);
		if (unit.superClass) take(this.#targetUnit(ref.module, unit.superClass, ref));
		for (const name of unit.members)
			for (const entry of this.#membersByName.get(name) ?? [])
				take(this.#ref(entry.module, entry.member.unit));
		if (unit.anyMember || unit.indexMember)
			for (const [name, entries] of this.#membersByName)
				if (unit.anyMember || isIndexName(name))
					for (const entry of entries) take(this.#ref(entry.module, entry.member.unit), true, false);
		return steps;
	}

	#report(reason: LinkUnfollowableReason, module: string, from: UnitRef | null, detail: string) {
		this.#unfollowable.push({ reason, detail, offset: 0, module, via: this.#via(from) });
	}

	#via(ref: UnitRef | null): CallReachStep[] {
		const chain: CallReachStep[] = [];
		for (
			let current = ref;
			current && chain.length < LONGEST_CHAIN;
			current = this.#reachedFrom.get(current) ?? null
		) {
			const unit = this.#unitFacts(current);
			chain.unshift({ module: current.module, name: unit.name, offset: unit.offset });
		}
		return chain;
	}

	#result(start: UnitRef | null): CallReachResult {
		// A value declared inside the called function is made anew by each call.
		const called = start ? this.#unitFacts(start) : null;
		const entry = called?.kind === 'module' ? null : called;
		const fresh = (module: string, closure: number | undefined) =>
			closure !== undefined &&
			entry !== null &&
			module === start!.module &&
			closure >= entry.offset &&
			closure < entry.end;
		const hostReads: CallReachResult['hostReads'][number][] = [];
		const moduleWrites: CallReachResult['moduleWrites'][number][] = [];
		const changingReads: CallReachResult['changingReads'][number][] = [];
		const unfollowable = [...this.#unfollowable];
		let engineMath = 0;
		for (const ref of this.#reachedFrom.keys()) {
			const unit = this.#unitFacts(ref);
			const site = { module: ref.module, via: this.#via(ref) };
			engineMath += unit.engineMath;
			for (const read of unit.hostReads)
				hostReads.push({ ...read, atImport: unit.kind === 'module', ...site });
			for (const write of unit.moduleWrites)
				if (!fresh(ref.module, write.closure)) moduleWrites.push({ ...write, ...site });
			if (unit.kind !== 'module') {
				const changing = new Set(this.#factsByModule.get(ref.module)!.changing);
				for (const read of unit.moduleReads) {
					const key = read.closure === undefined ? read.name : closureKey(read.name, read.closure);
					if (changing.has(key) && !fresh(ref.module, read.closure)) changingReads.push({ ...read, ...site });
				}
				for (const use of unit.uses) {
					const name = this.#changingImport(ref.module, use.target);
					if (name) changingReads.push({ name, offset: unit.offset, ...site });
				}
			}
			for (const entry of unit.unfollowable) unfollowable.push({ ...entry, ...site });
		}
		const modules = this.#moduleOrder.filter((module) => this.#factsByModule.get(module));
		return {
			modules,
			unitsReached: this.#reachedFrom.size,
			hostReads,
			moduleWrites,
			changingReads,
			dynamicImports: this.#dynamicImports,
			engineMath,
			workBound: this.#start ? this.#workBound(this.#start, this.#args) : null,
			unfollowable,
		};
	}

	// Without loops, recursion, callbacks or members that run without a call, each run of a unit counts its own sites
	// and makes at most its own number of calls, each into one unit it can reach: the bound follows the call graph.
	#workBound(start: UnitRef, args: readonly unknown[] | undefined): number | null {
		const bounds = new Map<UnitRef, number | null>();
		const visiting = new Set<UnitRef>();
		const bound = (ref: UnitRef): number | null => {
			if (bounds.has(ref)) return bounds.get(ref)!;
			if (visiting.has(ref)) return null;
			visiting.add(ref);
			const unit = this.#unitFacts(ref);
			const callees = unit.anyMember || unit.indexMember ? null : this.#callees(ref, ref === start);
			let deepest: number | null = 0;
			for (const callee of callees ?? []) {
				const below = bound(callee);
				deepest = below === null || deepest === null ? null : Math.max(deepest, below);
			}
			const run =
				callees === null || deepest === null
					? null
					: workOf(unit.work, ref === start ? args : undefined, deepest, (callback) =>
							bound(this.#ref(ref.module, callback)),
						);
			// Constructing a class runs its constructor without a call of its own.
			const result = run === null || unit.kind !== 'class' ? run : run + (deepest ?? 0);
			visiting.delete(ref);
			bounds.set(ref, result);
			return result;
		};
		return bound(start);
	}

	// The units a unit can run: what it calls or constructs, methods its member names reach, its constructor and parent
	// class; null when it hands a function on or reaches a member that runs without a call (an accessor, an iterator).
	#callees(ref: UnitRef, called: boolean): UnitRef[] | null {
		const unit = this.#unitFacts(ref);
		const callees: UnitRef[] = [];
		for (const use of unit.uses) {
			if (use.perElement || (called && use.returned)) continue;
			if (use.how === 'escape') {
				const target = this.#targetUnit(ref.module, use.target, ref);
				if (!target || this.#unitFacts(target).kind !== 'module') return null;
				continue;
			}
			const target = this.#targetUnit(ref.module, use.target, ref);
			if (!target || !this.#reachedFrom.has(target)) continue;
			if (this.#unitFacts(target).kind === 'module') continue;
			callees.push(target);
		}
		for (const name of unit.members) {
			if (IMPLICIT_MEMBERS.has(name)) return null;
			for (const entry of this.#membersByName.get(name) ?? []) {
				const member = this.#ref(entry.module, entry.member.unit);
				if (!this.#reachedFrom.has(member)) continue;
				if (entry.member.accessor) return null;
				callees.push(member);
			}
		}
		if (unit.superClass) {
			const parent = this.#targetUnit(ref.module, unit.superClass, ref);
			if (parent) callees.push(parent);
		}
		return callees;
	}
}

// One run's work: its sites, each call into the deepest callee, and each loop's trips times one trip's work.
function workOf(
	work: CallReachWork,
	args: readonly unknown[] | undefined,
	deepest: number,
	callbackBound: (unit: number) => number | null,
): number | null {
	let total = work.sites + work.calls * deepest;
	for (const loop of work.loops ?? []) {
		const trips = loop.trips ? tripCount(loop.trips, args) : null;
		if (trips === null) return null;
		let each = workOf(loop.work, args, deepest, callbackBound);
		if (each === null) return null;
		if (loop.callback !== undefined) {
			const callback = callbackBound(loop.callback);
			if (callback === null) return null;
			each += callback;
		}
		total += trips * each;
	}
	return total;
}

function tripValue(value: CallReachTripValue, args: readonly unknown[] | undefined): number | null {
	if ('number' in value) return value.number;
	const arg = args?.[('param' in value ? value.param : 'length' in value ? value.length : value.rest)];
	if ('param' in value) return typeof arg === 'number' && Number.isFinite(arg) ? arg : null;
	if ('length' in value) return Array.isArray(arg) || typeof arg === 'string' ? arg.length : null;
	return args ? Math.max(0, args.length - value.rest) : null;
}

function tripCount(trips: CallReachLoopTrips, args: readonly unknown[] | undefined): number | null {
	if ('over' in trips) return tripValue(trips.over, args);
	const from = tripValue(trips.from, args);
	const to = tripValue(trips.to, args);
	const step = tripValue(trips.step, args);
	if (from === null || to === null || step === null || !(step > 0)) return null;
	const span = trips.down ? from - to : to - from;
	const count = trips.inclusive ? Math.floor(span / step) + 1 : Math.ceil(span / step);
	return Math.max(0, count);
}

function pushTo<K, V>(map: Map<K, V[]>, key: K, value: V) {
	const list = map.get(key);
	if (list) list.push(value);
	else map.set(key, [value]);
}

function isIndexName(name: string): boolean {
	return name !== '' && String(Number(name)) === name;
}
