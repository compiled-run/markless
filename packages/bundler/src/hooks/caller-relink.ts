// The components some caller decides otherwise compile again inside the client build, and nothing else does.
// Apart from the transform's half: the docs site compiles in the browser, where nothing here can run.
import { refusedChildReads } from '../child-server-reads.ts';
import type { ChangingProps, ChildReadRefusal } from '../prop-flow.ts';
import { sameValue } from '../same-value.ts';
import type { CallerDecided, ClientCompile, CompiledRequest } from './caller-decided.ts';
import type { MarklessHookContext } from './hook-context.ts';

/**
 * Compiles again every waiting component some caller decides otherwise, and the files linking it. When that changes
 * code already in the graph, everything is put back and the end of the build finds the reason to run once more.
 * `prepare` derives what depends on the changing props and names the file that reads it.
 */
export async function relinkCallerDecided(
	ctx: MarklessHookContext,
	busy: boolean,
	prepare: () => Promise<string | undefined>,
): Promise<void> {
	const { internalOptions } = ctx;
	const { propFlow } = ctx.state.moduleMetadata;
	const calls = internalOptions.callerDecided;
	if (!calls) return;
	const compiles = [...calls.compiles.values()];
	const context = compiles.find((compile) => !compile.delivered)?.context;
	while (!busy && context) {
		const changing = propFlow.changingProps();
		const refused = await refusedChildReads(context, propFlow, ctx.getRoot(), false, (file) =>
			ctx.sources.textOf(context, file),
		);
		const affected = new Set([...changing.keys(), ...refused.map((read) => read.source)]);
		const { changingProps, childServerReads } = internalOptions;
		const known = { changingProps: new Map(changingProps), refused: childServerReads?.refused ?? [] };
		const next = {
			changingProps: mergeChangingProps(changingProps, changing),
			refused: mergeRefusals(known.refused, refused),
		};
		// What a compile did not settle, another one of the same input will not either.
		if (affected.size === 0 || sameValue(known, next)) break;
		internalOptions.changingProps = next.changingProps;
		internalOptions.childServerReads = { refused: next.refused };
		const derived = changing.size > 0 ? await prepare() : undefined;
		if (derived) affected.add(derived);
		if (await compileAgain(ctx, calls, affected)) continue;
		Object.assign(internalOptions, { changingProps, childServerReads });
		if (derived) await prepare();
		await compileAgain(ctx, calls, affected);
		break;
	}
	for (const { source } of compiles) calls.decided.add(source);
}

/** Returns whether every module the graph already has came out as it was. */
async function compileAgain(
	ctx: MarklessHookContext,
	calls: CallerDecided,
	affected: ReadonlySet<string>,
): Promise<boolean> {
	const changed = new Set<string>();
	let kept = true;
	for (const [source, compiles] of childrenFirst(calls)) {
		if (!affected.has(source) && !compiles.some(({ result }) => result.links.some((link) => changed.has(link))))
			continue;
		reopen(ctx, source);
		for (const compile of compiles) {
			const before = compile.result;
			compile.result = await compile.again();
			if (affected.has(source) || !sameValue(facts(before), facts(compile.result))) changed.add(source);
			if (compile.delivered && !sameValue(shipped(before), shipped(compile.result))) kept = false;
		}
	}
	return kept;
}

export function mergeChangingProps(
	known: ReadonlyMap<string, ChangingProps> | undefined,
	found: ReadonlyMap<string, ChangingProps>,
): ReadonlyMap<string, ChangingProps> {
	const merged = new Map(known);
	for (const [source, components] of found) {
		const all: Record<string, ReadonlyArray<string>> = { ...merged.get(source) };
		for (const [component, props] of Object.entries(components))
			all[component] = [...new Set([...(all[component] ?? []), ...props])];
		merged.set(source, all);
	}
	return merged;
}

export function mergeRefusals(
	known: ReadonlyArray<ChildReadRefusal>,
	found: ReadonlyArray<ChildReadRefusal>,
): ReadonlyArray<ChildReadRefusal> {
	const same = (left: ChildReadRefusal) => (right: ChildReadRefusal) =>
		left.source === right.source && left.graphNodeId === right.graphNodeId;
	return [...known, ...found.filter((read) => !known.some(same(read)))];
}

// The next publication of each generated module replaces this one instead of being merged with it.
function reopen({ state }: MarklessHookContext, source: string): void {
	state.moduleMetadata.propFlow.forgetServerReads(source);
	for (const [owner, compiled] of state.linkedTransformCache) {
		if (compiled.source !== source) continue;
		state.linkedTransformCache.delete(owner);
		for (const id of state.transformVirtualModules.get(owner) ?? []) {
			const module = state.virtualModules.get(id);
			if (module) state.virtualModules.set(id, { ...module, provisional: true });
		}
	}
}

function* childrenFirst(calls: CallerDecided): Generator<readonly [string, ClientCompile[]]> {
	const bySource = new Map<string, ClientCompile[]>();
	for (const compile of calls.compiles.values()) {
		const known = bySource.get(compile.source);
		if (known) known.push(compile);
		else bySource.set(compile.source, [compile]);
	}
	const seen = new Set<string>();
	const order: string[] = [];
	const visit = (source: string) => {
		if (seen.has(source)) return;
		seen.add(source);
		for (const { result } of bySource.get(source) ?? []) for (const link of result.links) visit(link);
		if (bySource.has(source)) order.push(source);
	};
	for (const source of bySource.keys()) visit(source);
	for (const source of order) yield [source, bySource.get(source)!];
}

const codeOf = (module: unknown) =>
	typeof module === 'object' && module !== null && 'code' in module ? module.code : module;

const shipped = ({ module, chunks, transformed }: CompiledRequest) => [
	codeOf(module),
	chunks,
	transformed?.virtualModules.map(({ id, source }) => [id, source]),
];

const facts = (compiled: CompiledRequest) => [
	shipped(compiled),
	compiled.transformed?.manifest,
	compiled.transformed?.moduleGraphInterface,
];
