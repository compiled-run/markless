// The page's plain scripts are written to be read; the build sends them without comments, spaces and long names.
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { minifySync, type Plugin } from 'vite';

const PUBLIC_DIR = fileURLToPath(new URL('../public/', import.meta.url));

/** The same script, smaller; one that does not parse stops the build. */
export function smallScript(fileName: string, source: string): string {
	const { code, errors } = minifySync(fileName, source, { module: false });
	if (errors.length > 0) throw new Error(`${fileName} does not parse: ${errors.map(({ message }) => message).join('; ')}`);
	return code;
}

/** Writes every script of `public/` smaller, under its own name, over the copy Vite makes of that folder. */
export function smallScripts(dir: string = PUBLIC_DIR): Plugin {
	return {
		name: 'compiled-website:small-scripts',
		apply: 'build',
		generateBundle() {
			if (this.environment?.config.consumer !== 'client') return;
			for (const fileName of readdirSync(dir).filter((file) => file.endsWith('.js')))
				this.emitFile({ type: 'asset', fileName, source: smallScript(fileName, readFileSync(join(dir, fileName), 'utf8')) });
		},
	};
}
