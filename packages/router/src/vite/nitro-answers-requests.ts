import { mkdir, writeFile } from 'node:fs/promises';
import { join } from 'pathe';
import { ANSWERS_PARAM, SHARED_ANSWER_HEADER } from '../changes.ts';

interface AnswersRequestNitro {
	readonly options: { readonly buildDir: string; plugins: string[] };
}

// A page's ask is a request for the page, so route rules and middleware treat it as one. Its answer is the asking
// viewer's own unless the page server marked it shared: the host's last look makes it private, whatever a route rule
// or middleware added after the page answered.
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
					`const param = ${JSON.stringify(ANSWERS_PARAM)};`,
					`const shared = ${JSON.stringify(SHARED_ANSWER_HEADER)};`,
					'export default function answersRequests(nitroApp) {',
					// Nitro's route-rule cache keeps a page whole by its path, without the query, so an ask would be handed the
					// cached page. A ranged request is one that cache neither serves nor stores; the page server ignores the range.
					"\tnitroApp.hooks?.hook('request', (event) => {",
					"\t\tif (event?.req?.method !== 'GET' || !event.url?.searchParams.has(param)) return;",
					'\t\ttry {',
					"\t\t\tevent.req.headers.set('range', 'bytes=0-');",
					'\t\t} catch {',
					'\t\t\tconst headers = new Headers(event.req.headers);',
					"\t\t\theaders.set('range', 'bytes=0-');",
					'\t\t\tconst request = new Request(event.req, { headers });',
					'\t\t\tfor (const name of ["context", "runtime", "ip", "waitUntil"]) if (name in event.req) Object.defineProperty(request, name, { value: event.req[name], configurable: true });',
					'\t\t\tevent.req = request;',
					'\t\t}',
					'\t});',
					"\tnitroApp.hooks?.hook('response', (response, event) => {",
					'\t\tif (!event?.url?.searchParams.has(param) || !response?.headers) return;',
					'\t\tif (response.headers.has(shared)) return void response.headers.delete(shared);',
					"\t\tresponse.headers.set('cache-control', 'private, no-store');",
					'\t});',
					'}',
					'',
				].join('\n'),
			);
			nitro.options.plugins.push(plugin);
		},
	};
}
