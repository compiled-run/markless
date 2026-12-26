import { mkdir, writeFile } from 'node:fs/promises';
import { join } from 'pathe';
import { PAGE_VALUES_HEADER, PAGE_VALUES_PATH_PREFIX } from '@markless/web/fns/page-values-protocol';
import { FRAGMENT_PATH_PREFIX, FRAGMENT_RESPONSE_HEADER } from './fragment-navigation.ts';

interface FragmentRequestNitro {
	readonly options: {
		readonly buildDir: string;
		readonly preset?: string;
		plugins: string[];
		routeRules?: Record<string, { isr?: unknown; cache?: unknown; swr?: unknown }>;
	};
}

// Route rules, middleware and request files see the page path a fragment or values request names, so a guard on a page also guards both.
export function fragmentRequestModule() {
	return {
		name: 'markless-router:fragment-requests',
		async setup(nitro: FragmentRequestNitro) {
			const dir = join(nitro.options.buildDir, 'markless-router');
			const plugin = join(dir, 'fragment-requests.mjs');
			await mkdir(dir, { recursive: true });
			await writeFile(
				plugin,
				[
					`const prefix = ${JSON.stringify(`${FRAGMENT_PATH_PREFIX}/`)};`,
					`const marker = ${JSON.stringify(FRAGMENT_RESPONSE_HEADER)};`,
					`const valuesPrefix = ${JSON.stringify(`${PAGE_VALUES_PATH_PREFIX}/`)};`,
					`const asked = ${JSON.stringify(PAGE_VALUES_HEADER)};`,
					'const fragments = new WeakSet();',
					'const values = new WeakSet();',
					// Nitro's route-rule cache keys on the page path and drops the ask; it never holds a ranged request.
					'function skipRouteCache(event) {',
					'\tconst { req } = event;',
					'\ttry {',
					"\t\treq.headers.set('range', 'bytes=0-');",
					'\t} catch {',
					'\t\tconst headers = new Headers(req.headers);',
					"\t\theaders.set('range', 'bytes=0-');",
					'\t\tevent.req = new Request(req, { headers });',
					'\t\tif (req.runtime) event.req.runtime = req.runtime;',
					'\t\tif (req.ip) event.req.ip = req.ip;',
					"\t\tif (typeof req.waitUntil === 'function') event.req.waitUntil = req.waitUntil.bind(req);",
					'\t}',
					'}',
					'export default function fragmentRequests(nitroApp) {',
					"\tnitroApp.hooks?.hook('request', (event) => {",
					'\t\tconst { pathname } = event.url;',
					'\t\tif (pathname.startsWith(valuesPrefix)) {',
					"\t\t\tconst at = pathname.indexOf('/', valuesPrefix.length);",
					'\t\t\tconst page = new URL(event.url.href);',
					"\t\t\tpage.pathname = at < 0 ? '/' : pathname.slice(at);",
					'\t\t\tevent.url = page;',
					'\t\t\tvalues.add(event);',
					"\t\t\tif (event.req.method === 'GET' || event.req.method === 'HEAD') skipRouteCache(event);",
					"\t\t\tevent.res?.headers?.set(asked, '1');",
					'\t\t\treturn;',
					'\t\t}',
					'\t\tif (!pathname.startsWith(prefix)) return;',
					'\t\tconst page = new URL(event.url.href);',
					'\t\tpage.pathname = pathname.slice(prefix.length - 1);',
					'\t\tevent.url = page;',
					'\t\tfragments.add(event);',
					// A header of its own makes h3 rebuild a returned Response, so even Response.redirect's headers can be rewritten.
					"\t\tevent.res?.headers?.set(marker, '1');",
					'\t});',
					// Last of all, so no header a page, middleware or route rule set lets a cache keep one visitor's values for another.
					"\tnitroApp.hooks?.hook('response', ({ headers }, event) => {",
					'\t\tif (!values.has(event)) return;',
					'\t\ttry {',
					'\t\t\tfor (const name of [...headers.keys()])',
					"\t\t\t\tif (name.endsWith('cdn-cache-control') || name === 'surrogate-control') headers.delete(name);",
					"\t\t\theaders.set('cache-control', 'no-store');",
					"\t\t\theaders.append('vary', asked);",
					'\t\t} catch {}',
					'\t});',
					// A redirect to another page of this app stays a fragment, so the router lands on it in place.
					"\tnitroApp.hooks?.hook('response', (response, event) => {",
					'\t\tif (!fragments.has(event) || response.status < 300 || response.status > 399) return;',
					"\t\tconst location = response.headers.get('location');",
					'\t\tif (!location) return;',
					'\t\tconst target = new URL(location, event.url);',
					'\t\tif (target.origin !== event.url.origin || target.pathname.startsWith(prefix)) return;',
					'\t\ttarget.pathname = prefix.slice(0, -1) + target.pathname;',
					'\t\ttry {',
					"\t\t\tresponse.headers.set('location', target.href);",
					'\t\t} catch {}',
					'\t});',
					'}',
					'',
				].join('\n'),
			);
			nitro.options.plugins.push(plugin);
			// Vercel matches the address as sent, and its cached functions receive neither the header nor the cookies.
			const rules = nitro.options.routeRules;
			if (
				rules &&
				nitro.options.preset?.startsWith('vercel') &&
				Object.values(rules).some((rule) => rule.isr || rule.cache || rule.swr)
			)
				rules[`${PAGE_VALUES_PATH_PREFIX}/**`] = { isr: false };
		},
	};
}
