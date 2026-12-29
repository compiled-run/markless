import type { JSXElement, Node, Program } from '@markless/yuku/yuku';
import { is } from '@markless/yuku/yuku/utils';
import type {
	ModuleGraphInterfaceArtifact,
	ModuleGraphInterfaceElementPlace,
	ModuleGraphInterfaceNesting,
	ModuleGraphInterfaceNestingPlaces,
	SemanticComponentEdge,
	SemanticGraphDiagnostic,
} from '../../artifacts.ts';
import { childNodes } from '../../ast/nodes.ts';
import { sourceSpan } from '../../ast/source.ts';
import {
	getDynamicTagExpression,
	getElementAttributes,
	getElementTagName,
	isHostTagName,
	moduleComponents,
	type ModuleComponent,
} from '../../ast/tsrx.ts';
import { brokenNesting, OTHER_CONTENT, OUTER_KINDS, UNKNOWN_ELEMENT } from '../../html-nesting.ts';
import { importedEdgeComponent } from '../link/component-target.ts';
import { componentMarkupRoot } from '../public-render/component-markup-root.ts';
import { isProjectedChildren } from '../../ast/projected-children.ts';
import { brokenNestingDiagnostic } from './element-nesting-diagnostic.ts';

export type NestedElement = {
	readonly tag: string;
	readonly place?: ModuleGraphInterfaceElementPlace;
};

type OpenElement = NestedElement;

/** An element of a component that a browser takes out of the elements the component is placed in. */
type Exposed = NestedElement & {
	/** It stands at the component's top level, with no element of the component around it. */
	readonly root: boolean;
};

type ComponentNesting = {
	/** By the kind of outer element it breaks in. */
	readonly breaksIn: Map<string, Exposed>;
	/** The elements around `{children}`, nearest first; undefined when there is not one place for them. */
	readonly childrenIn: () => ReadonlyArray<OpenElement> | undefined;
};

/** The browser took an element out: past the open element at this index, to where nothing about it is known, or away while its content stays. */
type Taken = { readonly past: number } | 'elsewhere' | 'dropped';

type Around = {
	/** Nearest first. */
	readonly open: ReadonlyArray<OpenElement>;
	/** Only some instances of the component draw this. */
	readonly sometimes: boolean;
};

const UNKNOWN: OpenElement = { tag: UNKNOWN_ELEMENT };
// Stands for the elements between a component's edge and an element inside it, which decide nothing.
const BETWEEN = 'span';

const tagsOf = (open: ReadonlyArray<OpenElement>): string[] => open.map(({ tag }) => tag);

export type ElementNesting = {
	readonly diagnostics: ReadonlyArray<SemanticGraphDiagnostic>;
	readonly fields: (componentName: string) => {
		readonly nesting?: ModuleGraphInterfaceNesting;
		readonly nestingPlaces?: ModuleGraphInterfaceNestingPlaces;
	};
};

/** The elements of a module that a browser would not leave where they are written, also across the components they are in. */
export function collectElementNesting(input: {
	readonly program: Program;
	readonly source: string;
	readonly filename: string;
	readonly componentEdges: ReadonlyArray<SemanticComponentEdge>;
	readonly importedModuleInterfaces?: Readonly<Record<string, ModuleGraphInterfaceArtifact>>;
}): ElementNesting {
	const components = new Map(
		moduleComponents(input.program).map((component) => [component.name, component]),
	);
	const edges = new Map(input.componentEdges.map((edge) => [edge.sourceSpan?.start, edge]));
	const known = new Map<string, ComponentNesting>();
	const placeOf = (node: Node): ModuleGraphInterfaceElementPlace => [
		lineAt(input.source, node.start),
		input.filename,
	];

	const nestingOf = (component: ModuleComponent): ComponentNesting => {
		const before = known.get(component.name);
		if (before) return before;
		const breaksIn = new Map<string, Exposed>();
		const slots: Array<ReadonlyArray<OpenElement> | undefined> = [];
		let done = false;
		const nesting = {
			breaksIn,
			childrenIn: () => (done && slots.length === 1 ? slots[0] : undefined),
		};
		// Set first: a component that places itself finds what stands before that place.
		known.set(component.name, nesting);
		walkMarkup(component, {
			children: ({ open, sometimes }) =>
				slots.push(sometimes || open.includes(UNKNOWN) ? undefined : open),
			element: (exposed, { open, sometimes }) => {
				if (sometimes || breaksIn.size === OUTER_KINDS.length) return;
				const around = tagsOf(open);
				const inside = exposed.root ? around : [BETWEEN, ...around];
				for (const kind of OUTER_KINDS) {
					if (breaksIn.has(kind)) continue;
					if (brokenNesting(exposed.tag, [...inside, kind])?.outer === inside.length)
						breaksIn.set(kind, { ...exposed, root: inside.length === 0 });
				}
			},
		});
		done = true;
		return nesting;
	};

	const placed = (node: JSXElement, tag: string): ComponentNesting | undefined => {
		const edge = edges.get(node.start);
		if (!edge?.importSource) {
			const own = components.get(tag);
			return own && nestingOf(own);
		}
		const moduleInterface = input.importedModuleInterfaces?.[edge.importSource];
		const component = importedEdgeComponent(edge, moduleInterface);
		return component && moduleInterface && importedNesting(component, moduleInterface.filename);
	};

	const walkMarkup = (
		component: ModuleComponent,
		visit: {
			readonly children?: (around: Around) => void;
			readonly element: (element: Exposed, around: Around, node: JSXElement) => Taken | void;
		},
	): void => {
		const all = (nodes: ReadonlyArray<Node>, around: Around) => {
			for (const node of nodes) walk(node, around);
		};
		const walk = (node: Node, around: Around): void => {
			switch (node.type) {
				case 'JSXFragment':
				case 'JSXCodeBlock':
				case 'BlockStatement':
				case 'CatchClause':
				case 'ReturnStatement':
				case 'SwitchCase':
				case 'JSXForExpression':
					return all(childNodes(node), around);
				case 'IfStatement':
				case 'JSXIfExpression':
				case 'JSXSwitchExpression':
					return all(childNodes(node), { ...around, sometimes: true });
				case 'JSXTryExpression':
					walk(node.block, around);
					for (const arm of [node.pending, node.handler])
						if (arm) walk(arm, { ...around, sometimes: true });
					return;
				case 'JSXExpressionContainer':
					if (isProjectedChildren(node.expression)) visit.children?.(around);
					return;
				case 'JSXElement':
					return element(node, around);
				default:
					return;
			}
		};
		const element = (node: JSXElement, around: Around): void => {
			const tag = getDynamicTagExpression(node) ? null : getElementTagName(node);
			const inside = (open: ReadonlyArray<OpenElement>) =>
				all(node.children, { ...around, open });
			if (!tag) return inside([UNKNOWN]);
			if (!isHostTagName(tag)) {
				const child = placed(node, tag);
				for (const exposed of new Set(child?.breaksIn.values()))
					visit.element(exposed, around, node);
				const slot = child?.childrenIn();
				return inside(slot ? [...slot, ...around.open] : [UNKNOWN]);
			}
			const own: OpenElement = { tag, place: placeOf(node) };
			// A hidden input may stand anywhere in a table.
			const hidden = tag === 'input' && mayBeHidden(node);
			const taken = hidden ? undefined : visit.element({ ...own, root: true }, around, node);
			if (OTHER_CONTENT.has(tag)) return;
			if (tag === 'template') return inside([own, UNKNOWN]);
			if (taken === 'elsewhere') return inside([UNKNOWN]);
			if (taken === 'dropped') return inside(around.open);
			inside([own, ...(taken ? around.open.slice(taken.past + 1) : around.open)]);
		};
		const root = componentMarkupRoot(component.node);
		if (root) walk(root, { open: [], sometimes: false });
	};

	const diagnostics: SemanticGraphDiagnostic[] = [];
	for (const component of components.values()) nestingOf(component);
	for (const component of components.values()) {
		// The rest of what stands in an element the browser already closed says nothing new.
		const reported = new Set<string>();
		walkMarkup(component, {
			element: (inner, { open }, node) => {
				const inside = tagsOf(open);
				const broken = brokenNesting(inner.tag, inner.root ? inside : [BETWEEN, ...inside]);
				if (!broken) return;
				const at = inner.root ? broken.outer : broken.outer - 1;
				const outer = open[at];
				if (!outer) return;
				const key = `${outer.place?.join(':')}:${outer.tag}`;
				if (!reported.has(key)) {
					reported.add(key);
					const drawnBy = getElementTagName(node);
					diagnostics.push(
						brokenNestingDiagnostic({
							rule: broken.rule,
							inner,
							outer,
							filename: input.filename,
							span: sourceSpan(node, input.filename),
							...(drawnBy && !isHostTagName(drawnBy) ? { drawnBy } : {}),
						}),
					);
				}
				if (broken.rule === 'in-table') return 'elsewhere';
				if (broken.rule === 'form') return 'dropped';
				return broken.rule === 'table-part' ? undefined : { past: at };
			},
		});
	}

	return {
		diagnostics,
		fields: (componentName) => {
			const nesting = known.get(componentName);
			return nesting ? nestingFields(nesting, input.filename) : {};
		},
	};
}

function mayBeHidden(input: JSXElement): boolean {
	return getElementAttributes(input).some((attribute) => {
		if (attribute.type !== 'JSXAttribute') return true;
		if (!is.JSXIdentifier(attribute.name) || attribute.name.name !== 'type') return false;
		return (
			attribute.value?.type !== 'Literal' ||
			String(attribute.value.value).toLowerCase() === 'hidden'
		);
	});
}

function lineAt(source: string, offset: number): number {
	let line = 1;
	for (let at = source.indexOf('\n'); at >= 0 && at < offset; at = source.indexOf('\n', at + 1))
		line++;
	return line;
}

type InterfaceComponent = ModuleGraphInterfaceArtifact['render']['components'][number];

function importedNesting(
	{ nesting, nestingPlaces }: InterfaceComponent,
	filename: string,
): ComponentNesting {
	const placed = (
		tag: string,
		place: ModuleGraphInterfaceElementPlace | undefined,
	): NestedElement => ({
		tag,
		...(place ? { place: [place[0], place[1] ?? filename] } : {}),
	});
	const childrenIn = nesting?.childrenIn?.map((tag, at) =>
		placed(tag, nestingPlaces?.childrenIn?.[at]),
	);
	return {
		breaksIn: new Map(
			Object.entries(nesting?.breaksIn ?? {}).map(([kind, [tag, root]]) => [
				kind,
				{ ...placed(tag, nestingPlaces?.breaksIn?.[kind]), root: root === true },
			]),
		),
		childrenIn: () => childrenIn,
	};
}

function nestingFields(
	nesting: ComponentNesting,
	filename: string,
): ReturnType<ElementNesting['fields']> {
	const childrenIn = nesting.childrenIn();
	const breaksIn = [...nesting.breaksIn];
	if (!childrenIn && breaksIn.length === 0) return {};
	const place = ({ place: written }: NestedElement): ModuleGraphInterfaceElementPlace =>
		written?.[1] === filename ? [written[0]] : (written ?? [0]);
	return {
		nesting: {
			...(breaksIn.length > 0
				? {
						breaksIn: Object.fromEntries(
							breaksIn.map(([kind, { tag, root }]) => [
								kind,
								root ? ([tag, true] as const) : ([tag] as const),
							]),
						),
					}
				: {}),
			...(childrenIn ? { childrenIn: tagsOf(childrenIn) } : {}),
		},
		nestingPlaces: {
			...(breaksIn.length > 0
				? {
						breaksIn: Object.fromEntries(
							breaksIn.map(([kind, exposed]) => [kind, place(exposed)]),
						),
					}
				: {}),
			...(childrenIn ? { childrenIn: childrenIn.map(place) } : {}),
		},
	};
}
