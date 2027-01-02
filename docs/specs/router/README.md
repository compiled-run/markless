# Markless Router Specs

Status: Draft

Markless Router is the routing layer of Markless. Its authoring contract is
Markless-first:

- UI route modules are `.tsui`, `.mdx` or `.md`; an `.md` page is plain Markdown (see `routing.md`).
- `.tsx` and `.jsx` route modules are not supported.
- Public imports use Markless names: `@markless/router` or curated `@markless/core/router`
  re-exports.
- The router TypeScript plugin lives inside `packages/router`.
- Top-level `api/`, `middleware/`, `pages/`, `document.tsui`, and `public/`
  remain the app shape.
- `document.tsui` either renders `<Html>` from `@markless/router`, whose
  attributes the router writes on the one `<html>` it serves (default
  `lang="en"`), or writes the `<html>` element itself, which is then served as
  the document root exactly as written. Either way the served document,
  prerendered file, fragment response and dev response carry one `<html>`.
- MDX is supported as a route file type. MDX routes may default-import `.tsui`
  component artifacts and render them as MDX JSX elements. Router MDX lowers
  component props from Satteri MDX/ESTree data for string attributes, boolean
  shorthand attributes, and literal-safe expression attributes. Nested static
  MDX children are passed through the TSUI `children` prop as escaped rendered
  HTML.
- Markless Router MDX does not execute arbitrary MDX JavaScript during browser
  resume. Spread attributes, non-literal expression attributes, non-literal
  inline MDX expressions, and non-`.tsui` component imports are unsupported
  until the router has an explicit MDX scope/payload contract for preserving
  those semantics without component re-execution or VDOM behavior.

Read order:

1. [`routing.md`](./routing.md)
2. [`cli.md`](./cli.md)
3. [`typed-routing.md`](./typed-routing.md)
