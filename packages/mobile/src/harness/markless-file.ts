import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { MARKLESS_SOURCE_ENDINGS } from '@markless/compiler/source-files';

/** The Markless file called `name` in `dir`, whichever ending it has. */
export function marklessFileIn(dir: string, name: string): string | undefined {
	return MARKLESS_SOURCE_ENDINGS.map((ending) => join(dir, `${name}${ending}`)).find((file) =>
		existsSync(file),
	);
}
