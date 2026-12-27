// A component whose callers decide part of its code hands that code to the client graph only once they are compiled.
import type { TransformPluginContext } from 'rolldown';
import type { ClientGraphGate } from '../build/runtime-parts.ts';
import type { TransformTsrxModuleResult } from '../types.ts';
import type { MarklessHookContext } from './hook-context.ts';

export type CompiledRequest = {
	/** The module the transform hands to the graph. */
	readonly module: unknown;
	/** The generated modules it adds to the graph as chunks. */
	readonly chunks: ReadonlyArray<{ readonly id: string; readonly type: string }>;
	readonly transformed?: TransformTsrxModuleResult;
	/** The files whose published facts this compile read. */
	readonly links: ReadonlyArray<string>;
};

export type ClientCompile = {
	readonly source: string;
	readonly context: TransformPluginContext;
	readonly again: () => Promise<CompiledRequest>;
	result: CompiledRequest;
	/** The graph has its code, so a later compile can no longer change it. */
	delivered: boolean;
};

/** One client build's compiles, kept until its module graph is complete. */
export type CallerDecided = {
	readonly gate: ClientGraphGate;
	readonly compiles: Map<string, ClientCompile>;
	/** Files with a compile that waits, or did. */
	readonly waited: Set<string>;
	readonly decided: Set<string>;
	/** The served render data every page loads beside its full form; known once the graph is. */
	fullForms?: ReadonlyMap<string, string>;
};

export const createCallerDecided = (gate: ClientGraphGate): CallerDecided => ({
	gate,
	compiles: new Map(),
	waited: new Set(),
	decided: new Set(),
});

function waits(ctx: MarklessHookContext, calls: CallerDecided, source: string): boolean {
	return (
		!calls.decided.has(source) &&
		(calls.waited.has(source) || ctx.state.moduleMetadata.propFlow.callersDecide(source))
	);
}

const resolver = (context: Pick<TransformPluginContext, 'resolve'>) => (id: string) => context.resolve(id);

/** Returns the compile the graph gets: the first one, or the one its callers led to. */
export async function deliverCompile(
	ctx: MarklessHookContext,
	context: TransformPluginContext,
	id: string,
	source: string,
	first: CompiledRequest,
	again: () => Promise<CompiledRequest>,
): Promise<CompiledRequest> {
	const calls = ctx.internalOptions.callerDecided;
	if (!calls) return first;
	const compile: ClientCompile = { source, context, again, result: first, delivered: false };
	calls.compiles.set(id, compile);
	// What a file links is part of its own code, so it waits with the components it links.
	if (waits(ctx, calls, source) || first.links.some((link) => waits(ctx, calls, link))) {
		calls.waited.add(source);
		await calls.gate.delay(id, resolver(context), { compiled: true });
	}
	compile.delivered = true;
	return compile.result;
}

/** Holds a generated module's load while the callers of its source are still being compiled. */
export async function awaitCallers(
	ctx: MarklessHookContext,
	context: Pick<TransformPluginContext, 'resolve'>,
	id: string,
	source: string | null,
): Promise<void> {
	const calls = ctx.internalOptions.callerDecided;
	if (calls && source !== null && waits(ctx, calls, source))
		await calls.gate.delay(id, resolver(context), { compiled: false });
}
