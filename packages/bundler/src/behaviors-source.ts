import { withQuery } from 'ufo';

export const MARKLESS_BEHAVIORS_SOURCE_QUERY = 'markless-behaviors';

/** The module that installs the loaders `source` or a component it renders needs: for `attach` and `onVisible`, and for `storage()`; empty otherwise. */
export function behaviorsSourceReference(source: string): string {
	return withQuery(source, { [MARKLESS_BEHAVIORS_SOURCE_QUERY]: null });
}
