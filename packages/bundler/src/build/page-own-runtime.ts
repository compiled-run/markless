import { marklessRuntimeSpecifierId } from './delegate-loader.ts';

/** The code a handler reads its form field with. */
export const FIELD_SPECIFIERS: ReadonlyArray<string> = [
	'@markless/web/fns/field-at-event',
	'@markless/web/fns/field-writes',
];

let moduleIds: ReadonlySet<string | undefined> | undefined;

/** Runtime that only pages whose handlers read their form field may load: no other page downloads or names it. */
export function isPageOwnRuntime(moduleId: string): boolean {
	moduleIds ??= new Set(
		[...FIELD_SPECIFIERS, '@markless/web/fns/field-capture'].map(
			marklessRuntimeSpecifierId,
		),
	);
	return moduleIds.has(moduleId.split('?')[0]);
}
