# Typed Routing

Status: Draft

Markless Router generates route declarations from `pages/`.

Generated files:

```txt
markless-router-env.d.ts
.output/markless/types/routes.d.ts
```

Everything Markless writes for tooling lives under one folder, `.output/markless/`:
generated types in `types/` and build facts (`byte-attribution.json`,
`bundle-graph.json`, `import-map.json` and the other reports) in `build/`.
Neither is served; files the browser downloads stay in `.output/public/_markless/`.

Generated route types use Markless names:

```ts
MarklessRouterStaticPageHref;
MarklessRouterConcretePageHref;
MarklessRouterRoutePattern;
MarklessRouterRouteParams;
MarklessRouterLinkProps;
MarklessRouterLinkHref;
```

Dynamic routes use file-route pattern syntax:

```tsrx
<Link href="/blog/[slug]" params={{ slug: post.slug }}>
	{post.title}
</Link>
```

Catch-all routes accept a string, number, or readonly segment array:

```tsrx
<Link href="/docs/[...slug]" params={{ slug: ['guides', 'intro'] }}>
	Docs
</Link>
```

Native anchor typing for TSRX host elements is deferred until the Markless TSRX
host-element type surface is stable. The first migration slice still generates
the route model and Link props so the later host contract can consume the same
artifact instead of inventing a second route type system.
