# {{packageName}}

Install the dependencies:

```sh
{{install}}
```

Start the dev server, then open {{devUrl}}:

```sh
{{run}} dev
```

Run the tests:

```sh
{{run}} test
```

Type-check every `.ts` and `.tsrx` file:

```sh
{{run}} typecheck
```

Build the app into a Worker in `.output/`, then run it on your machine in Cloudflare's local runtime:

```sh
{{run}} preview
```

Deploy it to Cloudflare. Wrangler asks you to log in the first time:

```sh
{{run}} deploy
```

The Worker's name and settings live in `wrangler.jsonc`. Add bindings for databases, storage and secrets there; the build merges them into `.output/server/wrangler.json`.
