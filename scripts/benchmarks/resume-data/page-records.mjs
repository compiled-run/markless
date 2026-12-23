// A served payload script's records in full: those the page names instead of sending come from its build's output.
import { readFileSync } from 'node:fs';
import { decodeProtocolPayloadLists } from '../../../packages/serializer/src/protocol-record-templates.ts';
import { fillCompiledRecords } from '../../../packages/serializer/src/protocol-compiled-records.ts';
import { marklessBuildManifestPath } from '../../../packages/bundler/src/build/build-manifests.ts';
import { MARKLESS_COMPILED_RECORDS } from '../../../packages/bundler/src/build/chunking.ts';

export function pageRecords(publicDir) {
	let modules;
	const find = (key) => {
		if (!publicDir) throw new Error('This page names records of its build: pass the build\'s public folder.');
		modules ??= JSON.parse(
			readFileSync(marklessBuildManifestPath(publicDir, MARKLESS_COMPILED_RECORDS), 'utf8'),
		).modules;
		return modules[key];
	};
	return (type, text) =>
		decodeProtocolPayloadLists(type, JSON.parse(text.includes('"compiled":{') ? fillCompiledRecords(text, find) : text));
}
