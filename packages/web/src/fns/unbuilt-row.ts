import type { ResumeKeyedRepeatRecord } from '../resume-types.ts';

const reported = new WeakMap<ResumeKeyedRepeatRecord, Set<unknown>>();

/** Dev only, loaded when a list skips an item: says once per list and key which item is missing from the page. */
export function marklessReportUnbuiltRow(repeat: ResumeKeyedRepeatRecord, rowKey: unknown): void {
	const keys = reported.get(repeat) ?? new Set();
	if (keys.has(rowKey)) return;
	reported.set(repeat, keys.add(rowKey));
	const node = repeat.collectionGraphNodeId ?? '';
	const list = [node.slice(node.lastIndexOf(':') + 1), ...repeat.collectionPath].join('.');
	const key = typeof rowKey === 'string' ? JSON.stringify(rowKey) : String(rowKey);
	const code = 'MARKLESS_KEYED_REPEAT_ROW_MINT_UNSUPPORTED';
	console.error(
		`${code}: the list @for (const ${repeat.itemName} of ${list}) cannot build a row in the browser for the new item with key ${key}, so that item is not on the page. The rows already on the page still move and leave with their items. The build's warning for this list says what its row holds that cannot be built. https://markless.dev/errors/${code}`,
	);
}
