import type { Program } from '@markless/yuku/yuku';
import { getIdentifierName, walkNode } from '../../ast/nodes.ts';
import { expressionSource, sourceSpan } from '../../ast/source.ts';
import type { SemanticGraphDiagnostic } from '../../artifacts.ts';
import { typeStripParameterPropertyDiagnostic } from './diagnostics.ts';

export const TYPE_STRIP_PARAMETER_PROPERTY_CODE = 'MARKLESS_TYPE_STRIP_PARAMETER_PROPERTY';

/** `constructor(public x: number)` anywhere in the module: a field the type remover cannot keep. */
export function parameterPropertyDiagnostics(
	program: Program,
	source: string,
	filename: string,
): SemanticGraphDiagnostic[] {
	const diagnostics: SemanticGraphDiagnostic[] = [];
	walkNode(program, (node) => {
		if (node.type !== 'ClassDeclaration' && node.type !== 'ClassExpression') return;
		const className = getIdentifierName(node.id);
		for (const member of node.body.body) {
			if (member.type !== 'MethodDefinition' || member.kind !== 'constructor') continue;
			for (const parameter of member.value.params) {
				if (parameter.type !== 'TSParameterProperty') continue;
				const declared = parameter.parameter;
				const target = declared.type === 'AssignmentPattern' ? declared.left : declared;
				diagnostics.push(
					typeStripParameterPropertyDiagnostic({
						className: className ? `class ${className}` : 'this class',
						parameterName: getIdentifierName(target) ?? expressionSource(parameter, source),
						source: expressionSource(parameter, source),
						sourceSpan: sourceSpan(parameter, filename),
					}),
				);
			}
		}
	});
	return diagnostics;
}
