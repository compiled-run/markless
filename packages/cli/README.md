# create-markless

Create Markless apps:

```sh
npm create markless@latest
```

(`npm create markless` requires a `create-markless` package on the registry,
which is not part of this release.)

## Editor settings

The CLI asks which editor you use and writes only that editor's settings:
`VS Code` writes `.vscode/settings.json` and `.vscode/extensions.json` (Cursor and
Windsurf read them too). `Zed` and `Other` write nothing: Zed has no extension
for `.tsui` files yet. The preselected answer, and the one `--yes` uses, is the editor whose
terminal is running the CLI (`TERM_PROGRAM=vscode` means VS Code, Cursor, or
Windsurf; `TERM_PROGRAM=zed` or `ZED_TERM=true` means Zed), and VS Code
otherwise. `--editor <vscode|zed|none>` answers up front.

## Scaffolding inside an existing workspace

If the new app lands inside a directory tree that already belongs to a pnpm,
npm, yarn, or bun workspace, and the app is not one of that workspace's
declared members, the CLI says so and asks what you want. The default is to keep
the app separate: only the app is installed, and the enclosing workspace's
config, lockfile, and `node_modules` are left exactly as they were.

Two flags answer that question up front, which is also how a non-interactive run
(`--yes`, no TTY, CI) chooses:

- `--workspace` — Add the app to the enclosing workspace, if there is one. This
  writes one member entry into the workspace's own config file
  (`pnpm-workspace.yaml` or the `workspaces` field of `package.json`),
  preserving that file's comments and formatting, and then installs at the workspace root.
- `--no-workspace` — Keep the app separate from the enclosing workspace.

Both flags do nothing when no enclosing workspace was found. Without
`--workspace`, no file outside the new app directory is ever written. An app
that already matches a member declaration is left alone entirely: no question,
no config change, and a normal workspace install.

pnpm 11 and later, and Yarn 4 since it turned the rule on, hold back packages released less
than a day ago. For an app inside your workspace the CLI prints the lines that let Markless
packages through, and never adds them to your settings itself.

npm before 11.6 stops with an error on the first install of Vite+ in a workspace
([npm/cli#9787](https://github.com/npm/cli/issues/9787)). There the CLI says so and runs
that one install as `npx npm@11.21.3 install`. Your own npm works after it, as long as
you keep `package-lock.json`. If you delete that file, run the same command again.

## Renaming .tsrx files to .tsui

```sh
npx create-markless@latest upgrade tsui --dry
npx create-markless@latest upgrade tsui
```

The first command shows the plan, and the second carries it out. It renames every `.tsrx` file
of the project and fixes the imports, exports, `import.meta.glob` patterns and `new URL` paths
that name one. It also updates `tsconfig.json`, lint, format and editor settings, `package.json`
and `.gitattributes`. An app that still uses `@markless/typescript-plugin` gets
`@markless/compiler` and TypeScript 7.1 in its place.

At the end the command lists every line that still names `.tsrx`, `@tsrx` or the old plugin.
Scripts come first, because they can fail without an error: one that removes unused CSS would
find no pages and take out styles your pages use. Comments and documents come last.

The command reads your code with the parser that comes with your Markless packages, so run
`npm install` first. It needs Markless 0.17 or newer. The renamed files need Markless 0.27 or
newer, and the command says so when an older one is installed.

The formatter that comes with a new app did not read `.tsrx` files, but it reads `.tsui`. Run
`vp fmt` once afterwards, or your check may report your pages.

`--skip <folder>` leaves a folder alone, such as an app of another framework. Repeat it for more.

Run it in a repository without uncommitted changes, or add `--allow-dirty`. It writes nothing
until the whole plan is made. If a run is stopped halfway, the next run puts your files back first.

See the repository for documentation: https://github.com/compiled-run/markless
