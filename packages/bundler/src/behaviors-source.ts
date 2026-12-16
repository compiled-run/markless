import { withQuery } from 'ufo';

export const MARKLESS_BEHAVIORS_SOURCE_QUERY = 'markless-behaviors';

/** The module that installs the behavior runtime loader when `source` or a component it renders has `attach` or `onVisible`; empty otherwise. */
export function behaviorsSourceReference(source: string): string {
	return withQuery(source, { [MARKLESS_BEHAVIORS_SOURCE_QUERY]: null });
}

export const MARKLESS_ROW_PARTS_SOURCE_QUERY = 'markless-row-parts';

/** The module that exports the row parts `source`'s rows need (`marklessRowParts`), an empty list when none. */
export function rowPartsSourceReference(source: string): string {
	return withQuery(source, { [MARKLESS_ROW_PARTS_SOURCE_QUERY]: null });
}
