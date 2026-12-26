import type { Node } from '@markless/yuku/yuku';
import { is } from '@markless/yuku/yuku/utils';
import { parseChunkCode, textOffsets, walkOffsets } from './chunk-ast.ts';
import { MARKLESS_EXECUTION_LOG_GLOBAL } from '../execution-log.ts';

export function executionLogIdentityOffsets(code: string, fileName: string): Set<number> {
	const offsets = new Set<number>();
	if (!code.includes(MARKLESS_EXECUTION_LOG_GLOBAL)) return offsets;
	const { program, errors } = parseChunkCode(fileName, code);
	if (errors.length)
		throw new Error(
			`Cannot preserve execution identities in ${fileName}: invalid emitted JavaScript.`,
		);
	walkOffsets(program, textOffsets(code, MARKLESS_EXECUTION_LOG_GLOBAL), {
		CallExpression({ callee, arguments: [argument] }) {
			const log = readObject(callee, 'add');
			const root = log && readObject(log, MARKLESS_EXECUTION_LOG_GLOBAL);
			if (
				root?.type === 'Identifier' &&
				root.name === 'globalThis' &&
				(is.StringLiteral(argument) ||
					(argument?.type === 'TemplateLiteral' && argument.expressions.length === 0))
			)
				offsets.add(argument.start);
		},
	});
	return offsets;
}

// The object `name` is read off, as `object.name` or `object["name"]`.
function readObject(node: Node, name: string): Node | undefined {
	if (node.type !== 'MemberExpression') return undefined;
	const { property } = node;
	const reads = node.computed
		? property.type === 'Literal' && property.value === name
		: property.type === 'Identifier' && property.name === name;
	return reads ? node.object : undefined;
}
