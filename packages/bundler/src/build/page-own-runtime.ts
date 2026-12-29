import { runtimeModuleIdsOf } from './bundle-graph.ts';

/** The code a handler reads its form field with. */
export const FIELD_SPECIFIERS: ReadonlyArray<string> = [
	'@markless/web/fns/field-at-event',
	'@markless/web/fns/field-follows',
	'@markless/web/fns/field-writes',
];

const PAGE_OWN_MODULE_IDS: ReadonlySet<string> = new Set(
	[
		...FIELD_SPECIFIERS,
		'@markless/web/fns/field-capture',
		'@markless/web/fns/queued-edits',
		'@markless/web/fns/number-field',
		'@markless/web/fns/storage-plane',
		'@markless/web/fns/storage-cookie-limit',
	].map((specifier) => specifier.slice('@markless/'.length)),
);

/** Runtime that only pages with a form field a handler answers, or with storage(), may load: no other page downloads or names it. */
export function isPageOwnRuntime(moduleId: string): boolean {
	return runtimeModuleIdsOf(moduleId.split('?')[0]!).some((id) => PAGE_OWN_MODULE_IDS.has(id));
}
