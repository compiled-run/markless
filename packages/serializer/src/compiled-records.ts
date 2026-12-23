// Apart from the package's own entry, which every page loads: only a page that names compiled records reads them.
export {
	compiledRecordSet,
	createCompiledRecordTable,
	type CompiledRecordTable,
} from './protocol-compiled-records-encode.ts';
export {
	fillCompiledRecords,
	type CompiledRecordRefs,
	type CompiledRecordSource,
	type RecordSet,
} from './protocol-compiled-records.ts';
