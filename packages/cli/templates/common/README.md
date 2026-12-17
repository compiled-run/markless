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

Lint every `.ts` and `.tsrx` file:

```sh
{{run}} lint
```

Build the app into `.output/`, then start the built server:

```sh
{{run}} build
node .output/server/index.mjs
```
