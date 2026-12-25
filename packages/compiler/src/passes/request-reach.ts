import type { SemanticGraphBinding } from '../artifacts.ts';
import type { AnalyzedModule } from '../js-ast.ts';
import { callReachOfModule } from './semantic-graph/call-reach-module.ts';
import type {
	CallReachHostRead,
	CallReachUnit,
	CallReachWork,
	ModuleCallReach,
} from './semantic-graph/call-reach-types.ts';
import { moduleSemantics } from './semantic-graph/shared-ast.ts';

const TOP_LEVEL = 0;
const SENDING_READS: ReadonlySet<CallReachHostRead['kind']> = new Set(['network', 'code', 'worker', 'node']);
const GLOBAL_OBJECTS: ReadonlySet<string> = new Set(['window', 'self', 'parent', 'top', 'opener', 'frames']);

/**
 * Whether the function that starts at an offset can send a request, from this module's call-reach facts. Code of
 * another module, and a value whose functions the module does not name, count as sending one.
 */
export function requestReach(input: {
	readonly filename: string;
	readonly source: string;
	readonly graphBindings: ReadonlyArray<SemanticGraphBinding>;
}): (functionStart: number | undefined) => boolean {
	let facts: ModuleCallReach | undefined;
	const graphNames = new Set(
		input.graphBindings.filter(({ kind }) => kind === 'state' || kind === 'computed').map(({ name }) => name),
	);
	return (functionStart) => {
		facts ??= callReachOfModule(moduleSemantics(input.source, input.filename) as unknown as AnalyzedModule);
		const start = facts.units.findIndex((unit) => unit.kind === 'function' && unit.offset === functionStart);
		return start < 0 || sends(facts, start, graphNames);
	};
}

function sends(facts: ModuleCallReach, start: number, graphNames: ReadonlySet<string>): boolean {
	const reached = new Set([start]);
	for (const index of reached) {
		const unit = facts.units[index]!;
		if (
			unit.unfollowable.length > 0 ||
			unit.hostReads.some(readSends) ||
			unit.calledValues?.some((name) => !graphNames.has(name)) ||
			facts.imports.some((record) => record.dynamic && record.unit === index)
		)
			return true;
		if (!callsAnything(unit)) continue;
		for (const { target } of [...unit.uses, ...(unit.superClass ? [{ target: unit.superClass }] : [])]) {
			// A module value can hold any function, and an import runs another module's code.
			if (!('unit' in target) || target.unit === TOP_LEVEL) return true;
			reached.add(target.unit);
		}
		for (const member of facts.members)
			if (unit.anyMember || unit.indexMember || unit.members.includes(member.name)) reached.add(member.unit);
	}
	return false;
}

function readSends(read: CallReachHostRead): boolean {
	if (SENDING_READS.has(read.kind)) return true;
	const [object, property] = read.name.split('.');
	return GLOBAL_OBJECTS.has(object!) && (property === undefined || property === 'fetch');
}

function callsAnything(unit: CallReachUnit): boolean {
	const calls = (work: CallReachWork): boolean =>
		work.calls > 0 || (work.loops ?? []).some((loop) => loop.callback !== undefined || calls(loop.work));
	return unit.kind === 'class' || calls(unit.work);
}
