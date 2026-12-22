import { fillCompiledRecords, type RecordSet } from '@markless/serializer/compiled-records';

/** A component module's compiled records, and those of the components it renders. */
export type CompiledRecordsModule = {
	readonly key: string;
	sets(): ReadonlyArray<RecordSet>;
	imports(): ReadonlyArray<CompiledRecordsModule | undefined>;
};

function recordFinder(
	page: CompiledRecordsModule,
): (key: string) => ReadonlyArray<RecordSet> | undefined {
	const byKey = new Map<string, CompiledRecordsModule>();
	const seen = new Set<CompiledRecordsModule>();
	const visit = (records: CompiledRecordsModule | undefined) => {
		if (!records || seen.has(records)) return;
		seen.add(records);
		byKey.set(records.key, records);
		records.imports().forEach(visit);
	};
	visit(page);
	return (key) => byKey.get(key)?.sets();
}

/** Writes a page's payload scripts out in full, before anything reads them, from the records its code was compiled to. */
export function marklessWriteRecords(root: ParentNode, page: CompiledRecordsModule): void {
	let find: ReturnType<typeof recordFinder> | undefined;
	for (const type of ['markless/state', 'markless/view']) {
		const script = root.querySelector(`script[type="${type}"]`);
		const text = script?.textContent;
		if (text?.includes('"compiled":{'))
			script!.textContent = fillCompiledRecords(text, (find ??= recordFinder(page)));
	}
}
