import type {
	CallReachGraph,
	CallReachMember,
	CallReachResult,
	CallReachStep,
	CallReachTarget,
	LinkUnfollowableReason,
	ModuleCallReach,
} from './call-reach-types.ts';
import { closureKey } from './call-reach-ast.ts';

type UnitRef = { readonly module: string; readonly unit: number };
type IndexedMember = { readonly module: string; readonly member: CallReachMember };
type Unfollowable = CallReachResult['unfollowable'][number];
// Export names already looked up in each module during one lookup, so `export *` cycles end.
type ExportsSeen = Map<string, Set<string>>;

const TOP_LEVEL = 0;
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
): CallReachResult {
	return new CallReachLinker(graph).link(moduleId, exportName);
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

	constructor(graph: CallReachGraph) {
		this.#graph = graph;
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
			engineMath,
			unfollowable,
		};
	}
}

function pushTo<K, V>(map: Map<K, V[]>, key: K, value: V) {
	const list = map.get(key);
	if (list) list.push(value);
	else map.set(key, [value]);
}

function isIndexName(name: string): boolean {
	return name !== '' && String(Number(name)) === name;
}
