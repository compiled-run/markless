import { COMPILED_RECORDS_MARK } from '../../../serializer/src/protocol-compiled-mark.ts';
import { fillCompiledRecords, type RecordSet } from '@markless/serializer/compiled-records';

type RenderData = {
	readonly components: Readonly<Record<string, { readonly state: RecordSet; readonly view: RecordSet }>>;
	readonly imports: Readonly<Record<string, RenderData>>;
};

/** Where a route's render data holds the records its pages may name. */
export type CompiledRecordsModule = {
	readonly renderData: RenderData;
	/** Each module that holds some: its key, the module before it whose render data imports it and as which import, and the sets that render data lacks. */
	readonly modules: ReadonlyArray<
		readonly [key: string, parent: number, place: number, unheld?: Readonly<Record<number, RecordSet>>]
	>;
};

function recordFinder(page: CompiledRecordsModule): (key: string) => ReadonlyArray<RecordSet> | undefined {
	const held: RenderData[] = [];
	for (const [, parent, place] of page.modules)
		held.push(parent < 0 ? page.renderData : Object.values(held[parent]!.imports)[place]!);
	return (key) => {
		const at = page.modules.findIndex((module) => module[0] === key);
		return at < 0
			? undefined
			: Object.values(held[at]!.components)
					.flatMap(({ state, view }) => [state, view])
					.map((set, index) => page.modules[at]![3]?.[index] ?? set);
	};
}

/** Writes a page's payload scripts out in full, before anything reads them, from the records its code was compiled to. */
export function marklessWriteRecords(root: ParentNode, page: CompiledRecordsModule): void {
	let find: ReturnType<typeof recordFinder> | undefined;
	for (const type of ['markless/state', 'markless/view']) {
		const script = root.querySelector(`script[type="${type}"]`);
		const text = script?.textContent;
		if (text?.includes(COMPILED_RECORDS_MARK))
			script!.textContent = fillCompiledRecords(text, (find ??= recordFinder(page)));
	}
}
