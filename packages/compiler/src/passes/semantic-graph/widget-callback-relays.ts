import type {
	LoweredStateRead,
	ModuleGraphInterfaceArtifact,
	SemanticComponentEdge,
	SemanticComponentPropBinding,
	SemanticComponentPropDeclaration,
	SemanticSharedCallbackBinding,
} from '../../artifacts.ts';
import { composesItself } from '../../component-edge-instance.ts';
import { type CallbackProps, type CalledProps, edgeCallbackProps, receivedPropName } from './level-callbacks.ts';

/** The props a component files into a widget callback slot, published so a composing module can see them. */
export function callbackSlotPropsField(
	bindings: ReadonlyArray<SemanticSharedCallbackBinding>,
	componentName: string,
): { readonly callbackSlotProps?: ReadonlyArray<string> } {
	const names = [
		...new Set(
			bindings
				.filter((binding) => binding.componentName === componentName)
				.map((binding) => binding.propName),
		),
	];
	return names.length > 0 ? { callbackSlotProps: names } : {};
}

/** The callback props a component calls and those its levels find by id, published so a composing module knows which it hands on. */
export function callbackPropsFields(
	{ called, level }: CallbackProps,
	tested: CalledProps,
	componentName: string,
): {
	readonly testedCallbackProps?: ReadonlyArray<string>;
	readonly calledProps?: Readonly<Record<string, number>>;
	readonly levelCallbackProps?: Readonly<Record<string, number>>;
} {
	const calls = called.get(componentName);
	const levels = level.get(componentName);
	const tests = tested.get(componentName);
	return {
		...(tests ? { testedCallbackProps: [...tests.keys()].sort() } : {}),
		...(calls ? { calledProps: Object.fromEntries(calls) } : {}),
		...(levels ? { levelCallbackProps: Object.fromEntries(levels) } : {}),
	};
}

// A callback a component only received has no symbol of its own for a widget slot, or a level of a component that renders itself, to name, so handing it on goes through `(value) => onChange?.(value)`.
export function relayWidgetCallbackProps(input: {
	readonly componentEdges: SemanticComponentEdge[];
	readonly componentPropBindings: ReadonlyArray<SemanticComponentPropDeclaration>;
	readonly sharedCallbackBindings: ReadonlyArray<SemanticSharedCallbackBinding>;
	readonly importedModuleInterfaces: Readonly<Record<string, ModuleGraphInterfaceArtifact>>;
	readonly callbackProps: CallbackProps;
}): void {
	input.componentEdges.forEach((edge, index) => {
		const { called, level } = input.callbackProps;
		const imported = input.importedModuleInterfaces;
		const levels = edgeCallbackProps(edge, level, 'levelCallbackProps', imported);
		// What a component that renders itself hands on belongs to one of its levels, so each level writes its own.
		const slotProps = childCallbackProps(
			edge,
			composesItself(edge.parentComponentName, input.componentEdges)
				? edgeCallbackProps(edge, called, 'calledProps', imported)
				: levels,
			input,
		);
		if (slotProps.size === 0) return;
		const props = edge.props.map((prop) => {
			const count = slotProps.get(prop.name);
			return count !== undefined && receivedPropRead(prop)
				? relayCallback(prop.name, prop.source, prop.sourceSpan, count, receivedPropName(prop, prop.name))
				: prop;
		});
		props.push(...spreadRelays({ ...edge, props }, slotProps, input.componentPropBindings));
		input.componentEdges[index] = {
			...edge,
			props: props.map((prop) =>
				prop.kind === 'callback' && levels.has(prop.name) ? { ...prop, levelCallback: true as const } : prop,
			),
		};
	});
}

// The callbacks among these props that reach the child in a spread, each written out so the child finds it by id.
function spreadRelays(
	edge: SemanticComponentEdge,
	names: ReadonlyMap<string, number>,
	bindings: ReadonlyArray<SemanticComponentPropDeclaration>,
): SemanticComponentPropBinding[] {
	return [...names].flatMap(([name, count]) => {
		if (edge.props.some((prop) => prop.name === name)) return [];
		const spread = edge.props.findLast((prop) => prop.kind === 'spread' && !prop.excludeNames.includes(name));
		if (spread?.kind !== 'spread') return [];
		const bindingId = bindings.find(
			(binding) =>
				binding.componentName === edge.parentComponentName && binding.localName === spread.source,
		)?.bindingId;
		const read: LoweredStateRead = {
			source: `${spread.source}.${name}`,
			...(spread.sourceSpan ? { sourceSpan: spread.sourceSpan } : {}),
			...(bindingId ? { bindingId } : {}),
			componentName: edge.parentComponentName,
			graphNodeId: spread.graphNodeId,
			path: [...spread.path, name],
		};
		return [relayCallback(name, read.source, spread.sourceSpan, count, receivedPropName(spread, name), read)];
	});
}

/** What an edge hands to a child that tells a callback it was given from none: only there does a relay name the prop it hands on. */
export function handTestedCallbacks(input: {
	readonly componentEdges: SemanticComponentEdge[];
	readonly componentPropBindings: ReadonlyArray<SemanticComponentPropDeclaration>;
	readonly importedModuleInterfaces: Readonly<Record<string, ModuleGraphInterfaceArtifact>>;
	readonly called: CalledProps;
	readonly tested: CalledProps;
}): void {
	const imported = input.importedModuleInterfaces;
	input.componentEdges.forEach((edge, index) => {
		const tested = edgeCallbackProps(edge, input.tested, 'testedCallbackProps', imported);
		if (tested.size === 0 && !edge.props.some((prop) => prop.kind === 'callback' && prop.relays)) return;
		const calls = edgeCallbackProps(edge, input.called, 'calledProps', imported);
		const counts = new Map([...tested.keys()].map((name) => [name, calls.get(name) ?? 0]));
		// Only a received callback has an id to hand on; one inside an object has none.
		const received = spreadRelays(edge, counts, input.componentPropBindings).filter(
			(prop) => prop.kind === 'callback' && prop.relays,
		);
		const props = [...edge.props, ...received].map((prop) => {
			if (prop.kind !== 'callback' || !prop.relays || tested.has(prop.name)) return prop;
			const { relays: _relays, ...plain } = prop;
			return plain;
		});
		const handsReceived = props.some(
			(prop) => tested.has(prop.name) && receivedPropName(prop, prop.name) !== undefined,
		);
		input.componentEdges[index] = { ...edge, props, ...(handsReceived ? { handsTestedCallback: true as const } : {}) };
	});
}

// Each callback prop the child finds by id, with how many arguments its calls pass; a widget's slot takes one.
function childCallbackProps(
	edge: SemanticComponentEdge,
	levels: ReadonlyMap<string, number>,
	input: Parameters<typeof relayWidgetCallbackProps>[0],
): ReadonlyMap<string, number> {
	const imported = edge.importSource
		? input.importedModuleInterfaces[edge.importSource]?.render.components.find(
				(component) => component.componentName === edge.childComponentName,
			)
		: undefined;
	const slots = edge.importSource
		? (imported?.callbackSlotProps ?? [])
		: input.sharedCallbackBindings
				.filter((binding) => binding.componentName === edge.childComponentName)
				.map((binding) => binding.propName);
	const counts = new Map(levels);
	for (const name of slots) counts.set(name, Math.max(counts.get(name) ?? 0, 1));
	return counts;
}

function receivedPropRead(prop: SemanticComponentPropBinding): boolean {
	return prop.kind === 'graph-reference' && prop.graphBindingKind === 'prop';
}

function relayCallback(
	name: string,
	received: string,
	sourceSpan: SemanticComponentPropBinding['sourceSpan'],
	argumentCount: number,
	relays: string | undefined,
	relayedRead?: LoweredStateRead,
): SemanticComponentPropBinding {
	const parameter = /^value\d*\b/.test(received) ? 'next' : 'value';
	const parameters = Array.from({ length: argumentCount }, (_, at) => parameter + (at || ''));
	return {
		name,
		source: `(${parameters.join(', ')}) => ${received}?.(${parameters.join(', ')})`,
		kind: 'callback',
		parameters,
		...(sourceSpan ? { sourceSpan } : {}),
		...(relays ? { relays } : {}),
		...(relayedRead ? { relayedRead } : {}),
	};
}
