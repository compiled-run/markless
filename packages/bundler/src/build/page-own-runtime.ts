import { marklessRuntimeSpecifierId } from './delegate-loader.ts';

export const FIELD_AT_EVENT_SPECIFIER = '@markless/web/fns/field-at-event';

let moduleIds: ReadonlySet<string | undefined> | undefined;

/** Runtime that only pages whose handlers read their form field may load: no other page downloads or names it. */
export function isPageOwnRuntime(moduleId: string): boolean {
	moduleIds ??= new Set(
		[FIELD_AT_EVENT_SPECIFIER, '@markless/web/fns/field-capture'].map(
			marklessRuntimeSpecifierId,
		),
	);
	return moduleIds.has(moduleId.split('?')[0]);
}
