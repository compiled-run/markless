// Apart from the package's own entry, which every page loads: only a page that names compiled records reads them.
export {
	compiledRecordSet,
	createCompiledRecordTable,
	type CompiledRecordTable,
} from './records/compiled-encode.ts';
export {
	fillCompiledRecords,
	type CompiledRecordRefs,
	type CompiledRecordSource,
	type RecordSet,
} from './records/compiled.ts';
