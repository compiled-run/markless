import { realpathSync } from 'node:fs';
import { resolve } from 'node:path';
import type { Plugin } from 'rolldown';

/** Turns off the packer's own choice of which files get types; `entryTypesPlugin` makes it instead. */
export const NO_ENTRY_TYPES: string[] = [];

/**
 * Gives every entry its types. The packer asks whether a file is an entry when it transforms the file, and Rolldown may
 * not know yet if another entry imports it: https://github.com/sxzz/rolldown-plugin-dts/issues/419
 */
export function entryTypesPlugin(): Plugin {
	const entries = new Map<string, string[]>();
	return {
		name: 'markless:entry-types',
		buildStart({ input, cwd = process.cwd() }) {
			entries.clear();
			if (Array.isArray(input))
				this.error('Name each entry, so its types get the same name.');
			for (const [name, file] of Object.entries(input)) {
				const id = realpathSync(resolve(cwd, file));
				entries.set(id, [...(entries.get(id) ?? []), name]);
			}
		},
		transform(_code, id) {
			for (const name of entries.get(id) ?? [])
				this.emitFile({
					type: 'chunk',
					id: id.replace(/\.ts$/, '.d.ts'),
					name: `${name}.d`,
				});
			entries.delete(id);
		},
		buildEnd(error) {
			if (!error && entries.size > 0)
				this.error(
					`These entries got no types: ${[...entries.values()].flat().join(', ')}`,
				);
		},
	};
}
