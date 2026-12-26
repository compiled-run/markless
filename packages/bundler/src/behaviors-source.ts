import { withQuery } from 'ufo';

export const MARKLESS_BEHAVIORS_SOURCE_QUERY = 'markless-behaviors';

/** The module that installs the behavior runtime loader when `source` or a component it renders has `attach` or `onVisible`; empty otherwise. */
export function behaviorsSourceReference(source: string): string {
	return withQuery(source, { [MARKLESS_BEHAVIORS_SOURCE_QUERY]: null });
}
