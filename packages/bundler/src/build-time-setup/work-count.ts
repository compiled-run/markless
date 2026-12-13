import { analyzeModuleCallReach, type ModuleCallReach } from '@markless/compiler';
import { RolldownMagicString, type Plugin } from 'rolldown';
import { fileHashOf, moduleCallReachOf } from '../hooks/call-reach.ts';
import { sha256 } from './call-plan.ts';
import { sourceHashOf, type InsideSite } from './inside-calls.ts';
import { insideRecorder, READS_SO_FAR } from './inside-record.ts';

/** What the run file exports beside the calls: the counter the child reads after each call. */
export const WORK_COUNT_EXPORT = '__marklessWork';

const COUNTER_ID = '\0markless-build-call-work';
const COUNTER = '__marklessWork';

/** What the run file exports for calls inside chosen calls: the recorder the child reads after each call. */
export const INSIDE_RECORD_EXPORT = '__marklessInside';
const INSIDE_ID = '\0markless-build-call-inside';
const INSIDE = '__marklessInside';

/** An inner call site the run file wraps, by the number the recorder reports it under. */
export type RunInsideSite = InsideSite & { readonly id: number };

/**
 * Counts the work a call does in its run: one unit per function body entered, loop iteration started and object,
 * array or instance made, at the sites the call-reach analysis found in each module. Work inside the engine's own
 * built-ins is not counted, so the count is the same on every machine and engine version that runs the same code.
 */
export function workCountPlugin(
	virtualSources: ReadonlyMap<string, string>,
	inside: readonly RunInsideSite[] = [],
): Plugin {
	return {
		name: 'markless:build-call-work-count',
		resolveId: (id) => (id === COUNTER_ID || id === INSIDE_ID ? id : null),
		load: (id) =>
			id === COUNTER_ID
				? 'export const work = { units: 0, of(value) { this.units++; return value; } };\n'
				: id === INSIDE_ID
					? `import { work } from ${JSON.stringify(COUNTER_ID)};\nexport const inside = (${insideRecorder.toString()})(work, () => globalThis.${READS_SO_FAR}?.() ?? 0);\n`
					: null,
		transform(code, id) {
			const sites = workSitesOf(id, code, virtualSources);
			const wrapped = inside.filter((site) => site.module === id && site.sourceHash === sourceHashOf(code));
			if (sites.length === 0 && wrapped.length === 0) return null;
			const output = new RolldownMagicString(code);
			for (const site of wrapped) {
				output.appendLeft(site.start, `${INSIDE}.at(${site.id}, `);
				output.prependRight(site.calleeEnd, site.readOnly.length > 0 ? `, ${JSON.stringify(site.readOnly)})` : ')');
			}
			if (wrapped.length > 0) output.append(`\nimport { inside as ${INSIDE} } from ${JSON.stringify(INSIDE_ID)};\n`);
			for (const site of sites) {
				if ('at' in site) output.appendRight(site.at, `;${COUNTER}.units++;`);
				else if (site.statement) {
					output.appendRight(site.start, `{${COUNTER}.units++;`);
					output.prependLeft(site.end, '}');
				} else {
					output.appendRight(site.start, ` ${COUNTER}.of(`);
					output.prependLeft(site.end, ')');
				}
			}
			output.append(`\nimport { work as ${COUNTER} } from ${JSON.stringify(COUNTER_ID)};\n`);
			return { code: output.toString() };
		},
	};
}

/** The entry's line that hands the child the counter. */
export const workCountExport = `export { work as ${WORK_COUNT_EXPORT} } from ${JSON.stringify(COUNTER_ID)};`;

/** The entry's line that hands the child the recorder of calls inside chosen calls. */
export const insideRecordExport = `export { inside as ${INSIDE_RECORD_EXPORT} } from ${JSON.stringify(INSIDE_ID)};`;

// The sites of the code the bundler is handed: the analysis's cached facts when it read these same bytes.
function workSitesOf(
	id: string,
	code: string,
	virtualSources: ReadonlyMap<string, string>,
): ModuleCallReach['workSites'] {
	if (id.startsWith('\0') || id.includes('?')) return [];
	if (!virtualSources.has(id)) {
		const facts = moduleCallReachOf(id);
		if (!facts) return [];
		if (facts.workSites.length === 0 || fileHashOf(id) === sha256(code)) return facts.workSites;
	}
	return analyzeModuleCallReach({ filename: id, source: code }).workSites;
}
