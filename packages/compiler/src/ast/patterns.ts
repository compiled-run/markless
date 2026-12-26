import type { Identifier, Node } from '@markless/yuku/yuku';

/** The identifiers a binding or assignment pattern names, in source order. */
export function patternIdentifiers(pattern: Node | null | undefined): Identifier[] {
	const names: Identifier[] = [];
	const visit = (node: Node | null | undefined): void => {
		if (node?.type === 'Identifier') names.push(node);
		else if (node?.type === 'ObjectPattern')
			for (const property of node.properties)
				visit(property.type === 'RestElement' ? property.argument : property.value);
		else if (node?.type === 'ArrayPattern') node.elements.forEach(visit);
		else if (node?.type === 'RestElement') visit(node.argument);
		else if (node?.type === 'AssignmentPattern') visit(node.left);
	};
	visit(pattern);
	return names;
}
