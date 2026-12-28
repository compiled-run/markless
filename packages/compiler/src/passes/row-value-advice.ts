import type { SemanticGraphArtifact, SemanticKeyedRepeat } from '../artifacts.ts';
import { mentionsName } from '../artifact-helpers/names.ts';

const UNWRITTEN =
	'Put the value into the list with a `computed()`, and read it from the item in the row.';

/** How to give a row a value that looks up state: the list carries it. */
export function rowValueAdvice(
	repeat: SemanticKeyedRepeat,
	graph: SemanticGraphArtifact,
	value: { readonly source: string; readonly name: string },
): string {
	if (repeat.itemPattern || repeat.itemAliases || repeat.enclosingRepeatId) return UNWRITTEN;
	if (graph.rowLocalReads?.some(({ inRow, name }) => inRow && mentionsName(value.source, name)))
		return UNWRITTEN;
	const { itemName: item, indexName, keyPath, indexKey, keyParts } = repeat;
	const list = repeat.writtenCollectionSource ?? repeat.collectionSource;
	const itself = keyPath.length === 0 && !indexKey && !keyParts;
	const parameters = [item, ...(indexName ? [indexName] : [])].join(', ');
	const made = `{ ${itself ? item : `...${item}`}, ${value.name}: ${value.source} }`;
	const [rows, row] =
		mentionsName(list, 'rows') || item === 'row' ? ['shownRows', 'shownRow'] : ['rows', 'row'];
	const key = itself
		? `${row}.${item}`
		: keyPath.length > 0
			? `${row}.${keyPath.join('.')}`
			: '…';
	return `Put the value into the list first: \`const ${rows} = computed(() => ${list}.map((${parameters}) => (${made})));\`. Then write \`@for (const ${row} of ${rows}; key ${key})\` and read \`${row}.${value.name}\`.`;
}
