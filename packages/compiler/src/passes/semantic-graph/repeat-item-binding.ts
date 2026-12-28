import type { JSXForExpression } from '@markless/yuku';
import type { Node } from '@markless/yuku/yuku';
import { isIdentifierName } from '@markless/yuku/yuku/utils';
import { getIdentifierName } from '../../ast/nodes.ts';

/** A name a destructured `@for` binds, and where on the row item its value sits. */
export type RepeatItemAlias = { readonly name: string; readonly path: ReadonlyArray<string> };

export type RepeatItemBinding = {
	readonly itemName: string;
	readonly aliases: ReadonlyArray<RepeatItemAlias>;
};

/**
 * The row item a `@for` header binds. A plain name is the item; a destructured
 * one (`const [key, value]`, `const { id, name }`) binds each of its names to a
 * path on an item the compiler names itself, so every pass reads the row through
 * one item as it does for a plain name. Null when the header binds nothing this
 * can follow: a default value, a rest element or a computed key.
 */
export function repeatItemBinding(node: JSXForExpression): RepeatItemBinding | null {
	const id = repeatItemPattern(node);
	if (!id) return null;
	const name = getIdentifierName(id);
	if (name) return { itemName: name, aliases: [] };
	const aliases = patternPaths(id);
	return aliases && { itemName: `marklessRowItem${id.start}`, aliases };
}

/** The path each name of a pattern reads, or null when the pattern has a default, a rest element or a computed key. */
export function patternPaths(pattern: Node): ReadonlyArray<RepeatItemAlias> | null {
	const aliases: RepeatItemAlias[] = [];
	return collectAliases(pattern, [], aliases) ? aliases : null;
}

/** The binding target of a `@for` header: an identifier or a destructuring pattern. */
export function repeatItemPattern({ left }: JSXForExpression): Node | undefined {
	return left.type === 'VariableDeclaration' ? left.declarations[0]?.id : left;
}

/** The path on the row item a source rooted in an alias reads (`name` or `name.first`), or null. */
export function aliasedItemPath(
	aliases: ReadonlyArray<RepeatItemAlias> | undefined,
	source: string,
): ReadonlyArray<string> | null {
	for (const alias of aliases ?? []) {
		if (source === alias.name) return alias.path;
		if (!source.startsWith(`${alias.name}.`)) continue;
		const rest = source.slice(alias.name.length + 1).split('.');
		return rest.every(isIdentifierName) ? [...alias.path, ...rest] : null;
	}
	return null;
}

function collectAliases(
	node: Node,
	path: ReadonlyArray<string>,
	out: RepeatItemAlias[],
): boolean {
	if (node.type === 'Identifier') {
		out.push({ name: node.name, path });
		return true;
	}
	if (node.type === 'ArrayPattern')
		return node.elements.every(
			(element, index) =>
				element === null ||
				(element.type !== 'RestElement' &&
					collectAliases(element, [...path, String(index)], out)),
		);
	if (node.type === 'ObjectPattern')
		return node.properties.every((property) => {
			if (property.type !== 'Property' || property.computed) return false;
			const { key, value } = property;
			const quoted = key.type === 'Literal' && typeof key.value === 'string' ? key.value : null;
			const name = getIdentifierName(key) ?? quoted;
			return name !== null && collectAliases(value, [...path, name], out);
		});
	return false;
}

/** Every name a `@for` header binds for its row: the item, each destructured name, and the index. */
export function rowBoundNames(
	repeat:
		| {
				readonly itemName: string;
				readonly itemAliases?: ReadonlyArray<RepeatItemAlias>;
				readonly indexName?: string;
		  }
		| undefined,
): string[] {
	if (!repeat) return [];
	return [
		repeat.itemName,
		...(repeat.itemAliases ?? []).map((alias) => alias.name),
		...(repeat.indexName ? [repeat.indexName] : []),
	];
}

/** How a diagnostic names a row's item: the loop name, or the destructuring as written. */
export function rowItemLabel(repeat: {
	readonly itemName: string;
	readonly itemPattern?: string;
}): string {
	return repeat.itemPattern ?? repeat.itemName;
}

/** The collection as the author wrote it, for messages and for pairing a repeat with its `@for`. */
export function writtenCollection(repeat: {
	readonly collectionSource: string;
	readonly writtenCollectionSource?: string;
}): string {
	return repeat.writtenCollectionSource ?? repeat.collectionSource;
}
