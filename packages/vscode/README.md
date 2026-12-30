# TSUI

![TSUI: TypeScript with user interface elements](images/header-violet.png)

TSUI is TypeScript with user interface elements.

It's what you write [Markless](https://markless.dev) in.

![A counter in a .tsui file: a let, a button and the number of times it was pressed](images/counter-dark.png)

This extension reads `.tsui` files:

- Colours for TypeScript, elements, styles and `@{ }`, `@if`, `@for`, `@switch` and `@try`.
- Brackets, comments, indentation and folding.
- Closing tags: type `<div>` and `</div>` follows. Turn it off with `tsui.autoClosingTags.enabled`.
- Blocks: type `@` and pick `@if`, `@for`, `@switch` or `@try`.
- CSS in `<style>`: hover, completion, colour swatches, problems, and go to definition for variables and classes. Your `css.lint` settings apply.
- Class names: hover a name in `class="…"` to see its rules, Cmd-click it to go to them.
- Emmet in elements and styles. To turn it off, set `"emmet.excludeLanguages": ["tsui"]`.

The CSS and class name help reads your files with the `@markless/compiler` in your project, so install your packages and trust the workspace.

## Start an app

```sh
npm create markless@latest
```

## Types

Types, errors and rename come from TypeScript 7. Install the [TypeScript 7 extension](https://marketplace.visualstudio.com/items?itemName=TypeScriptTeam.native-preview) beside this one. They start to work in `.tsui` files once your version of Markless reads those files.

## Where it comes from

TSUI is derived from TSRX, as it was in December 2026, and keeps its TypeScript-based syntax.

TSUI is an independent project and isn't affiliated with Microsoft.
