import type {
	ModuleGraphInterfaceArtifact,
	SemanticComponentEdge,
	SemanticComponentPropBinding,
	SourceSpan,
} from '../../artifacts.ts';
import { getComponentFunction } from '../../ast/tsrx.ts';
import { composesItself } from '../../component-edge-instance.ts';
import { propCalls } from './render-prop-calls.ts';
import type { WalkState } from './types.ts';

/** Per component, callback props, each with the most arguments a call passes. */
export type CalledProps = ReadonlyMap<string, ReadonlyMap<string, number>>;

export type CallbackProps = {
	/** Called by the component, or by one it hands them to. */
	readonly called: CalledProps;
	/** Those a component that renders itself finds by id, one level at a time, and those any callback handed to it calls. */
	readonly level: CalledProps;
};

type ImportedInterfaces = Readonly<Record<string, ModuleGraphInterfaceArtifact>>;
type Field = 'calledProps' | 'levelCallbackProps' | 'testedCallbackProps';

export function callbackProps(
	state: WalkState,
	edges: ReadonlyArray<SemanticComponentEdge>,
	imported: ImportedInterfaces,
): CallbackProps {
	const semantic = state.semantic();
	const calls = new Map(
		semantic.program.body.flatMap((statement) => {
			const component = getComponentFunction(statement);
			return component ? [[component.name, propCalls(component.node, semantic)] as const] : [];
		}),
	);
	const called = new Map<string, Map<string, number>>();
	for (const [name, own] of calls)
		for (const { prop, call } of own) add(called, name, prop, argumentCount(call));
	// `onClick={onPick}` is written as no call.
	for (const { componentName, relayedPropName } of state.graph.events)
		if (componentName && relayedPropName) add(called, componentName, relayedPropName, 1);
	spread(called, 'calledProps', edges, imported, () => []);

	const level = new Map<string, Map<string, number>>();
	for (const [name, props] of called) if (composesItself(name, edges)) level.set(name, new Map(props));
	spread(level, 'levelCallbackProps', edges, imported, (parent, span) =>
		(calls.get(parent) ?? []).filter(({ call }) => call.start >= span.start && call.end <= span.end),
	);
	return { called, level };
}

/** The callback props of these the component an edge renders has. */
export function edgeCallbackProps(
	edge: SemanticComponentEdge,
	props: CalledProps,
	field: Field,
	imported: ImportedInterfaces,
): ReadonlyMap<string, number> {
	if (!edge.importSource) return props.get(edge.childComponentName) ?? new Map();
	const child = imported[edge.importSource]?.render.components.find(
		(component) => component.componentName === edge.childComponentName,
	);
	const names = child?.[field] ?? {};
	return new Map(Array.isArray(names) ? names.map((name) => [name, 0]) : Object.entries(names));
}

/** The callback props whose absence a component tells: one it tests, one its levels find by id, or one it hands to such a component. */
export function testedCallbackProps(
	tests: Readonly<Record<string, ReadonlyArray<string>>>,
	level: CalledProps,
	edges: ReadonlyArray<SemanticComponentEdge>,
	imported: ImportedInterfaces,
): CalledProps {
	const tested = new Map([...level].map(([name, props]) => [name, new Map(props)] as const));
	for (const [name, props] of Object.entries(tests)) for (const prop of props) add(tested, name, prop, 0);
	spread(tested, 'testedCallbackProps', edges, imported, () => []);
	return tested;
}

// A component that hands a prop on, or calls it from a callback it hands on, has it too.
function spread(
	props: Map<string, Map<string, number>>,
	field: Field,
	edges: ReadonlyArray<SemanticComponentEdge>,
	imported: ImportedInterfaces,
	callsWithin: (parent: string, span: SourceSpan) => ReturnType<typeof propCalls>,
): void {
	for (let grew = true; grew; ) {
		grew = false;
		for (const edge of edges)
			for (const [name, count] of edgeCallbackProps(edge, props, field, imported)) {
				const parent = edge.parentComponentName;
				const prop = edge.props.findLast(
					(candidate) =>
						candidate.name === name ||
						(candidate.kind === 'spread' && !candidate.excludeNames.includes(name)),
				);
				if (!prop) continue;
				const received = receivedPropName(prop, name);
				if (received) grew = add(props, parent, received, count) || grew;
				if (prop.kind !== 'callback' || !prop.sourceSpan) continue;
				// A helper the callback names is written outside it.
				for (const span of [prop.sourceSpan, ...(prop.definitionSpans ?? [])])
					for (const { prop: within, call } of callsWithin(parent, span))
						grew = add(props, parent, within, argumentCount(call)) || grew;
			}
	}
}

function add(props: Map<string, Map<string, number>>, component: string, prop: string, count: number): boolean {
	const known = props.get(component) ?? new Map<string, number>();
	if ((known.get(prop) ?? -1) >= count) return false;
	props.set(component, known.set(prop, count));
	return true;
}

/** The prop of the parent a child's prop is, handed on as it came. */
export function receivedPropName(prop: SemanticComponentPropBinding, name: string): string | undefined {
	if (prop.kind === 'callback') return prop.relays;
	if (prop.kind !== 'spread' && !(prop.kind === 'graph-reference' && prop.graphBindingKind === 'prop'))
		return undefined;
	const path = prop.kind === 'spread' ? [...prop.path, name] : prop.path;
	const whole = prop.graphNodeId === 'prop:props' ? path : [prop.graphNodeId.slice('prop:'.length), ...path];
	return whole.length === 1 ? whole[0] : undefined;
}

// How many arguments a spread one stands for is not known.
const SPREAD_ARGUMENTS = 8;

function argumentCount(call: ReturnType<typeof propCalls>[number]['call']): number {
	const spreads = call.arguments.some((argument) => argument.type === 'SpreadElement');
	return call.arguments.length + (spreads ? SPREAD_ARGUMENTS : 0);
}
