import type {
	CallReachGraph,
	CallReachLoopTrips,
	CallReachMember,
	CallReachModuleWrite,
	CallReachResult,
	CallReachStep,
	CallReachTarget,
	CallReachTripValue,
	CallReachWork,
	ExportWriter,
	LinkUnfollowableReason,
	ModuleCallReach,
} from './call-reach-types.ts';
import { closureKey } from './call-reach-ast.ts';
import { useKeepsLiteral, useKeepsLiteralThrough, type ParameterUsesOf } from './plain-values.ts';

type UnitRef = { readonly module: string; readonly unit: number };
type IndexedMember = { readonly module: string; readonly member: CallReachMember };
type Unfollowable = CallReachResult['unfollowable'][number];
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
 * accessor whose owner exists. What cannot be followed is reported, never assumed away.
 */
export function linkCallReach(
	graph: CallReachGraph,
	moduleId: string,
	exportName: string,
	args?: readonly unknown[],
): CallReachResult {
	return new CallReachLinker(graph, args).link(moduleId, exportName);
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
	#start: UnitRef | null = null;
	#args: readonly unknown[] | undefined;

	constructor(graph: CallReachGraph, args: readonly unknown[] | undefined) {
		this.#graph = graph;
		this.#args = args;
	}

	link(moduleId: string, exportName: string): CallReachResult {
		this.#evaluate(moduleId, null);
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
		for (let next = 0; next < this.#queue.length; next++) this.#follow(this.#queue[next]!);
		this.#start = start;
		return this.#result(start);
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
		if (target.name === '*') return this.#ref(next, TOP_LEVEL);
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
			if (target) this.#evaluate(target, current);
		});
		for (const use of unit.uses) {
			const target = this.#targetUnit(current.module, use.target, current);
			if (!target) continue;
			if (this.#unitFacts(target).kind !== 'class') this.#enter(target, current);
			else if (use.how !== 'member') this.#construct(target, current);
			else if (use.member === '(static initialiser)') this.#enter(target, current);
		}
	}

	// An imported value that can change after it loads: its own module changes it, or, for a literal, some module of
	// the app may write into it (without the app's uses, any module may).
	#changingImport(
		module: string,
		target: CallReachTarget,
		depth = 0,
	): { readonly name: string; readonly writer?: ExportWriter } | null {
		if (!('import' in target) || target.name === '*' || depth > LONGEST_CHAIN) return null;
		const next = this.#importTargets.get(module)?.get(target.import);
		const facts = next ? this.#factsByModule.get(next) : undefined;
		if (!next || !facts) return null;
		if (facts.changingExports.includes(target.name)) return { name: target.name };
		// A data module hands each importer the same object under every name it exports.
		const plainName = facts.data ? 'default' : target.name;
		if (facts.plainExports && Object.hasOwn(facts.plainExports, plainName)) {
			const exported = this.#exportWriter(next, facts, plainName);
			const writer = exported === null ? this.#fixedFromWriter(next, facts.plainExports[plainName]!.local, depth) : exported;
			return writer === null ? null : { name: target.name, ...(writer ? { writer } : {}) };
		}
		const own = facts.exports[target.name];
		if (own) {
			const changing = this.#changingImport(next, own, depth + 1);
			return changing && { ...changing, name: target.name };
		}
		for (const star of facts.starExports) {
			const changing = this.#changingImport(next, { import: star, name: target.name }, depth + 1);
			if (changing) return { ...changing, name: target.name };
		}
		return null;
	}

	// A method called on an import that is a function its module's literal holds: it has no way back to the literal.
	#runsHeldFunction(module: string, through: CallReachModuleWrite['through'], depth = 0): boolean {
		if (!through || depth > LONGEST_CHAIN) return false;
		const next = this.#importTargets.get(module)?.get(through.import);
		const facts = next ? this.#factsByModule.get(next) : undefined;
		if (!next || !facts) return false;
		const plain = facts.plainExports?.[through.name];
		if (plain) return useKeepsLiteral(plain.shape, { how: 'call', path: through.path, exact: through.exact, offset: 0 });
		const own = facts.exports[through.name];
		if (own && 'import' in own && own.name !== '*')
			return this.#runsHeldFunction(next, { ...through, import: own.import, name: own.name }, depth + 1);
		if (own) return false;
		return facts.starExports.some((star) =>
			this.#runsHeldFunction(next, { ...through, import: star }, depth + 1),
		);
	}

	readonly #parameterUsesOf: ParameterUsesOf = (module, into) => {
		const facts = this.#factsByModule.get(module);
		const index = facts?.imports.findIndex((record) => record.specifier === into.specifier && !record.dynamic) ?? -1;
		let next = this.#importTargets.get(module)?.get(index);
		let name = into.name;
		for (let depth = 0; next && depth <= LONGEST_CHAIN; depth++) {
			const target = this.#factsByModule.get(next);
			const params = target?.parameterUses?.[name];
			if (params) {
				const uses = into.arg < params.length ? params[into.arg] : params.at(-1) === null ? null : [];
				return uses ? { module: next, uses } : null;
			}
			const own = target?.exports[name];
			if (!own || !('import' in own) || own.name === '*') return null;
			next = this.#importTargets.get(next)?.get(own.import);
			name = own.name;
		}
		return null;
	};

	// Null when no module writes into the export; undefined when it may change and nothing names where.
	#exportWriter(module: string, facts: ModuleCallReach, name: string): ExportWriter | null | undefined {
		if (!this.#graph.exportWriter) return facts.data ? null : undefined;
		return this.#graph.exportWriter(module, name);
	}

	// A literal the module exports, read by its own functions, changes when an importer writes into it.
	#writtenLocal(module: string, local: string, depth = 0): ExportWriter | null | undefined {
		const facts = this.#factsByModule.get(module)!;
		for (const [name, plain] of Object.entries(facts.plainExports ?? {})) {
			if (plain.local !== local) continue;
			const writer = this.#exportWriter(module, facts, name);
			if (writer !== null) return writer;
		}
		return this.#fixedFromWriter(module, local, depth);
	}

	// A value computed at load from other module values is as fixed as they are; one handed to imported functions as
	// fixed as they leave it.
	#fixedFromWriter(module: string, local: string, depth: number): ExportWriter | null | undefined {
		const passes = this.#factsByModule.get(module)?.plainPasses?.[local];
		for (const use of passes?.uses ?? [])
			if (!useKeepsLiteralThrough(passes!.shape, use, module, this.#parameterUsesOf))
				return { module, offset: use.offset, how: 'escape' };
		const sources = this.#factsByModule.get(module)?.fixedFrom?.[local];
		if (!sources) return null;
		if (depth > LONGEST_CHAIN) return undefined;
		for (const source of sources) {
			if ('local' in source) {
				if (this.#factsByModule.get(module)!.changing.includes(source.local)) return undefined;
				const writer = this.#writtenLocal(module, source.local, depth + 1);
				if (writer !== null) return writer;
				continue;
			}
			const changing = this.#changingImport(module, { import: source.import, name: source.name }, depth + 1);
			if (changing) return changing.writer;
		}
		return null;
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
		// A value declared inside the called function is made anew by each call, and so is one declared in any function
		// the call runs that loading the modules never runs: no instance of it outlives the call.
		const called = start ? this.#unitFacts(start) : null;
		const entry = called?.kind === 'module' ? null : called;
		const loaded = this.#loadReach();
		const fresh = (module: string, closure: number | undefined) => {
			if (closure === undefined) return false;
			if (entry !== null && module === start!.module && closure >= entry.offset && closure < entry.end) return true;
			const owner = this.#innermostFunction(module, closure);
			return owner !== null && this.#reachedFrom.has(owner) && !loaded.has(`${module}\n${owner.unit}`);
		};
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
				if (!fresh(ref.module, write.closure) && !this.#runsHeldFunction(ref.module, write.through))
					moduleWrites.push({ ...write, ...site });
			if (unit.kind !== 'module') {
				const changing = new Set(this.#factsByModule.get(ref.module)!.changing);
				for (const read of unit.moduleReads) {
					const key = read.closure === undefined ? read.name : closureKey(read.name, read.closure);
					if (changing.has(key) && !fresh(ref.module, read.closure)) {
						changingReads.push({ ...read, ...site });
						continue;
					}
					const writer = read.closure === undefined ? this.#writtenLocal(ref.module, read.name) : null;
					if (writer !== null) changingReads.push({ ...read, ...(writer ? { writer } : {}), ...site });
				}
				for (const use of unit.uses) {
					const changing = this.#changingImport(ref.module, use.target);
					if (changing) changingReads.push({ ...changing, offset: unit.offset, ...site });
				}
			}
			for (const entry of unit.unfollowable) unfollowable.push({ ...entry, ...site });
		}
		const modules = this.#moduleOrder.filter((module) => this.#factsByModule.get(module));
		return {
			modules,
			unitsReached: this.#reachedFrom.size,
			sharedImports: this.#sharedImports(modules),
			hostReads,
			moduleWrites,
			changingReads,
			engineMath,
			workBound: this.#start ? this.#workBound(this.#start, this.#args) : null,
			unfollowable,
		};
	}

	// Every unit loading the reached modules runs, with no call: their top levels and what those reach.
	#loadReach(): Set<string> {
		const load = new CallReachLinker(this.#graph, undefined);
		for (const module of this.#moduleOrder) if (this.#factsByModule.get(module)) load.#evaluate(module, null);
		for (let next = 0; next < load.#queue.length; next++) load.#follow(load.#queue[next]!);
		return new Set([...load.#reachedFrom.keys()].map((ref) => `${ref.module}\n${ref.unit}`));
	}

	// The function or class whose body declares what sits at `offset`; null at the top level.
	#innermostFunction(module: string, offset: number): UnitRef | null {
		let found: number | null = null;
		this.#factsByModule.get(module)!.units.forEach((unit, index) => {
			if (index === TOP_LEVEL || offset < unit.offset || offset >= unit.end) return;
			const known = found === null ? null : this.#factsByModule.get(module)!.units[found]!;
			if (!known || unit.offset >= known.offset) found = index;
		});
		return found === null ? null : this.#ref(module, found);
	}

	#sharedImports(modules: readonly string[]): string[] {
		const shared = new Set<string>();
		for (const module of modules) {
			const targets = this.#importTargets.get(module);
			this.#factsByModule.get(module)!.units.forEach((unit, index) => {
				if (index !== TOP_LEVEL && this.#reachedFrom.has(this.#ref(module, index))) return;
				for (const use of unit.uses) {
					const target = 'import' in use.target ? targets?.get(use.target.import) : undefined;
					if (target) shared.add(target);
				}
			});
		}
		return modules.filter((module) => shared.has(module));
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
