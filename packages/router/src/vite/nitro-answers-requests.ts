import { mkdir, writeFile } from 'node:fs/promises';
import { join } from 'pathe';
import { ANSWERS_PATH_PREFIX } from '../changes.ts';

interface AnswersRequestNitro {
	readonly options: { readonly buildDir: string; plugins: string[] };
}

// Route rules, middleware and request files see the page path an answers request names, so a guard on a page also
// guards its loaded values; a redirect stays a redirect, which the page takes as "no longer yours".
export function answersRequestModule() {
	return {
		name: 'markless-router:answers-requests',
		async setup(nitro: AnswersRequestNitro) {
			const dir = join(nitro.options.buildDir, 'markless-router');
			const plugin = join(dir, 'answers-requests.mjs');
			await mkdir(dir, { recursive: true });
			await writeFile(
				plugin,
				[
					`const prefix = ${JSON.stringify(`${ANSWERS_PATH_PREFIX}/`)};`,
					'export default function answersRequests(nitroApp) {',
					"\tnitroApp.hooks?.hook('request', (event) => {",
					'\t\tconst { pathname } = event.url;',
					'\t\tif (!pathname.startsWith(prefix)) return;',
					// The version and the held digests come first, one segment each; the page path follows.
					"\t\tconst version = pathname.indexOf('/', prefix.length);",
					"\t\tconst held = version < 0 ? -1 : pathname.indexOf('/', version + 1);",
					'\t\tif (held < 0) return;',
					'\t\tconst page = new URL(event.url.href);',
					'\t\tpage.pathname = pathname.slice(held);',
					'\t\tevent.url = page;',
					'\t});',
					'}',
					'',
				].join('\n'),
			);
			nitro.options.plugins.push(plugin);
		},
	};
}
