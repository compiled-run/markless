// Runs the callbacks an attach or onVisible calls, loaded only by a page whose analysis found one that does.
import type { RuntimeGraph } from '@markless/runtime';
import { marklessIsBoundSymbolId, marklessRowScopedSymbolContext } from '../resume-events.ts';
import type { ResumeDomElement, ResumeRuntimeInput, ResumeSymbol, ResumeSymbolContext } from '../resume-types.ts';
import { marklessRecordRowScope } from './instance-scope.ts';
import { marklessRowLocals } from './row-locals.ts';

type LoadSymbol = ResumeRuntimeInput['loadSymbol'];
type Rows = Parameters<typeof marklessRowLocals>[0] & { readonly graph: RuntimeGraph };

/** Loads symbols that can run a callback, by the id the page's own loader answers and with the items of the rows around the element. */
export function callbackLoader(loadSymbol: LoadSymbol, rows?: Rows): LoadSymbol {
	// Read when called: a listener outlives the item its row was drawn with.
	const callSymbol = (symbol: ResumeSymbol, _symbolId: string, context: ResumeSymbolContext) => {
		const element = context.element as ResumeDomElement | undefined;
		const locals = rows && element ? { ...context.locals, ...marklessRowLocals(rows, element) } : context.locals;
		return symbol({ ...context, locals });
	};
	const invokeSymbol = async (symbolId: string, context: ResumeSymbolContext) => {
		try {
			return await callSymbol(await load(symbolId), symbolId, context);
		} catch (error) {
			// The behavior called this from a listener nothing awaits, so the failure is reported as that listener's own would be.
			reportError(error);
			return undefined;
		}
	};
	const load = async (symbolId: string) => {
		const symbol = await loadSymbol(symbolId);
		const placedSymbol: ResumeSymbol = (context) => {
			const placed = rows && marklessIsBoundSymbolId(symbolId) ? inRow(rows, { ...context, graph: context.graph ?? rows.graph }) : context;
			// A caller that readied its callbacks hands its own invokeSymbol on.
			return symbol({ invokeSymbol, callSymbol, loadSymbol: load, ...placed });
		};
		return symbol.marklessCalls ? Object.assign(placedSymbol, { marklessCalls: symbol.marklessCalls }) : placedSymbol;
	};
	return load;
}

// A bound symbol's id names only its component edge; the element's host id names the row it is in.
function inRow(rows: Rows, context: ResumeSymbolContext & { readonly graph: RuntimeGraph }): ResumeSymbolContext {
	for (const [hostNodeId, element] of rows.elementsByHostId) {
		if (element !== context.element) continue;
		const scope = marklessRecordRowScope(hostNodeId, context.graph);
		return scope ? { ...context, ...marklessRowScopedSymbolContext(context, scope) } : context;
	}
	return context;
}
