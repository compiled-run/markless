import type { Node } from '@markless/yuku/yuku';
import type { PublicRenderModuleInput } from '../../artifacts.ts';
import type { FunctionNode } from '../../ast/nodes.ts';

export type ComponentEdge = PublicRenderModuleInput['semanticGraph']['componentEdges'][number];

export type PublicRenderRoot = {
	readonly component: FunctionNode;
	readonly componentName: string;
	readonly root: Node;
	readonly propNames: ReadonlyArray<string>;
};
