import { expect, test } from 'vitest';
import {
	assertNoEndpointConflicts,
	buildRouteManifestFromFileIds,
	manifestUnderBase,
	matchRouteManifest,
	type RouteManifest,
} from '../src/route-manifest.ts';

const routePairs = (manifest: RouteManifest) =>
	manifest.routes.map((route) => [route.pathname, route.file]);

test('builds Markless Router routes from .tsui, .mdx and .md pages only', () => {
	const manifest = buildRouteManifestFromFileIds([
		'/pages/index.tsui',
		'/pages/about.tsui',
		'/pages/blog/[slug].tsui',
		'/pages/docs/[...slug].mdx',
		'/pages/plain.md',
		'/pages/notes.txt',
		'/pages/legacy.tsx',
		'/pages/legacy.jsx',
	]);

	expect(routePairs(manifest)).toEqual([
		['/', 'pages/index.tsui'],
		['/about', 'pages/about.tsui'],
		['/blog/:slug', 'pages/blog/[slug].tsui'],
		['/docs/**', 'pages/docs/[...slug].mdx'],
		['/plain', 'pages/plain.md'],
	]);
});

test('keeps top-level request and asset directories out of UI routes', () => {
	const manifest = buildRouteManifestFromFileIds([
		'/pages/index.tsui',
		'/api/health.tsui',
		'/middleware/auth.tsui',
		'/public/example.tsui',
		'/src/pages/hidden.tsui',
	]);

	expect(routePairs(manifest)).toEqual([['/', 'pages/index.tsui']]);
});

test('matches static routes before dynamic routes and extracts params', () => {
	const manifest = buildRouteManifestFromFileIds([
		'/pages/blog/[slug].tsui',
		'/pages/blog/test.tsui',
		'/pages/docs/[...slug].mdx',
	]);

	expect(matchRouteManifest('/blog/test', manifest)).toMatchObject({
		route: { file: 'pages/blog/test.tsui' },
		params: {},
	});
	expect(matchRouteManifest('/blog/hello', manifest)).toMatchObject({
		route: { file: 'pages/blog/[slug].tsui' },
		params: { slug: 'hello' },
	});
	expect(matchRouteManifest('/docs/guides/getting-started', manifest)).toMatchObject({
		route: { file: 'pages/docs/[...slug].mdx' },
		params: { slug: 'guides/getting-started' },
	});
	expect(matchRouteManifest('/missing', manifest)).toBeUndefined();
});

test('matches a page whose file name a URL percent-encodes', () => {
	const manifest = buildRouteManifestFromFileIds([
		'/pages/a b.tsui',
		'/pages/folder with space/æøå.tsui',
		'/pages/[slug].tsui',
	]);

	expect(matchRouteManifest('/a%20b', manifest)?.route.file).toBe('pages/a b.tsui');
	expect(matchRouteManifest('/folder%20with%20space/%C3%A6%C3%B8%C3%A5', manifest)?.route.file).toBe(
		'pages/folder with space/æøå.tsui',
	);
	expect(matchRouteManifest('/a%2', manifest)?.route.file).toBe('pages/[slug].tsui');
});

test('decodes params one path segment at a time, as web routers do', () => {
	const manifest = buildRouteManifestFromFileIds([
		'/pages/item/[itemId].tsui',
		'/pages/files/[...path].tsui',
	]);
	const params = (pathname: string) => matchRouteManifest(pathname, manifest)?.params;

	expect(params('/item/tag%3Aone')).toEqual({ itemId: 'tag:one' });
	expect(params('/item/blood%20orange')).toEqual({ itemId: 'blood orange' });
	expect(params('/item/a+b')).toEqual({ itemId: 'a+b' });
	expect(params('/item/%C3%A6%C3%B8')).toEqual({ itemId: 'æø' });
	expect(params('/item/left%2Fright')).toEqual({ itemId: 'left/right' });
	expect(params('/item/100%25')).toEqual({ itemId: '100%' });
	expect(params('/item/bad%E0%A4%A')).toEqual({ itemId: 'bad%E0%A4%A' });
	expect(params('/files/a%20b/c%3Ad')).toEqual({ path: 'a b/c:d' });
	expect(params('/files/x%2Fy/z')).toEqual({ path: 'x/y/z' });
	expect(params('/files/ok%20/bad%zz')).toEqual({ path: 'ok /bad%zz' });
});

test('reserves root status pages without adding normal status routes', () => {
	const manifest = buildRouteManifestFromFileIds([
		'/pages/index.tsui',
		'/pages/404.tsui',
		'/pages/500.mdx',
	]);

	expect(routePairs(manifest)).toEqual([['/', 'pages/index.tsui']]);
	expect(manifest.statusPages).toEqual({
		notFound: 'pages/404.tsui',
		error: 'pages/500.mdx',
	});
});

test('fails on route conflicts across TSUI and MDX', () => {
	expect(() => buildRouteManifestFromFileIds(['/pages/docs.tsui', '/pages/docs.mdx'])).toThrow(
		['Route conflict: /docs is defined by both:', '- pages/docs.mdx', '- pages/docs.tsui'].join(
			'\n',
		),
	);
});

test('fails on static and dynamic route conflicts with exact files', () => {
	expect(() =>
		buildRouteManifestFromFileIds(['/pages/blog.tsui', '/pages/blog/index.tsui']),
	).toThrow(
		[
			'Route conflict: /blog is defined by both:',
			'- pages/blog.tsui',
			'- pages/blog/index.tsui',
		].join('\n'),
	);
	expect(() =>
		buildRouteManifestFromFileIds(['/pages/blog/[id].tsui', '/pages/blog/[slug].tsui']),
	).toThrow(
		[
			'Route conflict: /blog/:param is defined by both:',
			'- pages/blog/[id].tsui',
			'- pages/blog/[slug].tsui',
		].join('\n'),
	);
});

test('serves page files under pages/api/ as pages beside the endpoints in api/', () => {
	const manifest = buildRouteManifestFromFileIds([
		'/pages/api/index.tsui',
		'/pages/api/reference.mdx',
		'/pages/api/contact.tsui',
	]);
	expect(routePairs(manifest)).toEqual([
		['/api', 'pages/api/index.tsui'],
		['/api/contact', 'pages/api/contact.tsui'],
		['/api/reference', 'pages/api/reference.mdx'],
	]);
	expect(() =>
		assertNoEndpointConflicts(manifest, [
			'api/health.ts',
			'api/users/[id].get.ts',
			'api/contact.post.ts',
		]),
	).not.toThrow();
});

test('fails when a page and an endpoint both answer a GET at one address', () => {
	expect(() =>
		assertNoEndpointConflicts(buildRouteManifestFromFileIds(['/pages/api/health.tsui']), [
			'api/health.get.ts',
		]),
	).toThrow(
		[
			'Route conflict: /api/health is answered by both a page and an endpoint:',
			'- pages/api/health.tsui',
			'- api/health.get.ts',
		].join('\n'),
	);
	expect(() =>
		assertNoEndpointConflicts(buildRouteManifestFromFileIds(['/pages/api/[name].tsui']), [
			'api/users.ts',
		]),
	).toThrow('Route conflict: /api/users is answered by both a page and an endpoint:');
	expect(() =>
		assertNoEndpointConflicts(buildRouteManifestFromFileIds(['/pages/api/index.tsui']), [
			'api/[...rest].ts',
		]),
	).not.toThrow();
});

test('fails on non-final catch-all segments', () => {
	expect(() => buildRouteManifestFromFileIds(['/pages/docs/[...slug]/edit.tsui'])).toThrow(
		'Catch-all route segments must be final: pages/docs/[...slug]/edit.tsui',
	);
});

test('orders routes without a locale collator, which costs the first client navigation', () => {
	const localeCompare = String.prototype.localeCompare;
	String.prototype.localeCompare = () => {
		throw new Error('route manifests must not build an ICU collator');
	};
	try {
		const manifest = buildRouteManifestFromFileIds([
			'pages/zeta.tsui',
			'pages/Alpha.tsui',
			'pages/alpha.tsui',
			'pages/[slug].tsui',
			'pages/index.tsui',
		]);
		expect(manifest.routes.map((route) => route.pathname)).toEqual([
			'/',
			'/Alpha',
			'/alpha',
			'/zeta',
			'/:slug',
		]);
	} finally {
		String.prototype.localeCompare = localeCompare;
	}
});

test('under a base every page answers below its folder, and nowhere else', () => {
	const pages = buildRouteManifestFromFileIds(['pages/index.tsui', 'pages/teas/[name].tsui']);
	const manifest = manifestUnderBase(pages, '/shop/');
	for (const home of ['/shop', '/shop/'])
		expect(matchRouteManifest(home, manifest)?.route.file).toBe('pages/index.tsui');
	expect(matchRouteManifest('/shop/teas/green', manifest)?.params).toEqual({ name: 'green' });
	expect(matchRouteManifest('/teas/green', manifest)).toBeUndefined();
	expect(matchRouteManifest('/shopping', manifest)).toBeUndefined();
	expect(manifestUnderBase(pages, '/')).toBe(pages);
});
