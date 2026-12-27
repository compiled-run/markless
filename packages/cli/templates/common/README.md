# {{packageName}}

It needs Node.js 22.22+, 24.11+ or 26+.

Install the dependencies:

```sh
{{install}}
```

Start the dev server, then open {{devUrl}}:

```sh
{{run}} dev
```

Run the tests once, or keep them running as you edit:

```sh
{{run}} test
{{run}} test:watch
```

Format, lint and type-check everything, as CI would:

```sh
{{run}} check
```

Type-check every `.ts` and `.tsui` file:

```sh
{{run}} typecheck
```

Lint every `.ts` and `.tsui` file{{lintNote}}:

```sh
{{run}} lint
```

Build the app into `.output/`, then start the built server:

```sh
{{run}} build
node .output/server/index.mjs
```
