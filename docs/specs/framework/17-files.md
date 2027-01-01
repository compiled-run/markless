# 17. Files: a Folder of the Project as a Typed List

Status: in progress, 2027-01-01. The owner approved the shape and the name. Each part below says whether it is in the
first version.

```tsui
import { files } from '@markless/core';

export type Show = { city: string; date: string };
export default function Tour() @{
	const shows = files<Show>('./shows');
	<ul>@for (const show of shows; key show.name) { <li>{show.frontmatter.city}</li> }</ul>
}
```

`files` lists files that ship with the app. The build finds and reads them, so the same code works on a host with no
project folder, such as Cloudflare Workers or a phone. It never reads or writes while the app runs: uploads and saving
belong to file storage or a database, and a list from an API is an ordinary function call.

## Contract (first version)

- **What it returns.** An array, one item for each `.md` and `.mdx` file directly in the folder, sorted by `name`.
  Each item has `name` (the file name without its ending) and `frontmatter` (the details at the top of the file).
  Filtering and sorting are `.filter()` and `.sort()`. There is no address on an item: a folder is not a page.
- **Two files with one name** (`a.md` and `a.mdx`) fail the build, naming both.
- **The folder** is one string literal: relative to the calling file (`./posts`), a `package.json` `imports` name
  (`#content/posts`), or a `tsconfig.json` `paths` name. Anything else, and a folder that does not exist, fails the build
  at the call. An empty folder is an empty array.
- **Where it may be called.** Inside a component, like `state()`, or at the top level of a `.ts` or `.tsui` file, to share
  one list between files. The list is fixed at build time either way: a call inside a component makes nothing per render
  and is not state. Anywhere else (a handler, a `computed`, a loop, a block, another function, a `.js` file) the build
  refuses the call and says where to write it. The type stays at module level.
- **How a call is recognised.** Through the analyzer's import binding for `files` from `@markless/core`, renamed imports
  included. Never by the text of the call.
- **The type is required.** `files('./posts')` without one is a type error.
- **In development,** adding, removing or editing a file updates the list.
- **Cost.** An app that never calls `files` is byte-identical to a build without it.

## What reaches the browser

Measured on 0.30.0, 300 made-up posts of 600 words, on a page whose button shortens the list and shows only titles:

| How the list is made | Transferred | Post text sent |
|---|---|---|
| Plain list, nothing to press | 5 KB | no |
| `import.meta.glob`, whole modules | 318 KB | all of it |
| The same, mapped to name and title | 196 KB | all of it |
| Name and title only, written by hand | 70 KB | no |

1. **A post's text is never part of the list,** in the page or in any browser file. First version.
2. **Only the frontmatter fields the browser's code can read are sent.** Not in the first version: every field is sent.
   Existing facts answer a part of it each, and no one of them says which fields of an item are read. The compiler knows
   which paths of a *prop* a component reads (`derivePaths`) and whether the browser reads a page prop at all
   (`server-only-props`); the bundler knows which fixed paths of an imported constant generated code reads
   (`constant-slices`, which stops at `shows.filter(...)`).

   **The missing fact:** for each list a `files()` call makes, the set of item paths that browser code reads, or "all". It
   follows an item from the list into the parameter of an array method's callback, the variable of a `@for`, a
   destructuring, a conditional that picks between two lists, and a component's prop, across every file that imports the
   list, and answers "all" when an item goes anywhere else. It has to be settled for the whole app before the module with
   the list and the page's saved data are written. It belongs in the analyzer, next to the prop paths.

Measured with `files()` inside the component, same page and posts: 51 KB, and no post text in any response. That includes
one field nothing on the page reads; the list is in the page's saved data and in the file the button loads.

## Checking posts against the type

The TypeScript content mapper reads `.md` and `.mdx` files. For a file in a folder some `files<T>()` call names:

- a missing field, a wrong value or an unknown field is an error in that file, on the line of the field (on the opening
  `---` when a field is missing);
- the folder and `T` come from the call itself. There is no setting to write;
- `T` may be declared in the calling file, imported there, or written in place. In a `.tsui` file it needs no `export`: the
  mapper hands it to the posts under a name no author sees. A `.ts` file is not mapped, so there a `T` that is neither
  exported nor behind an exported list is an error that says to export it. A `T` declared inside a function is an error
  that says to move it to the top of the file;
- two calls that name one folder each check it;
- names and short lists of values are suggested while the details are written, and renaming a field of `T` renames it in
  the posts.

For every other `.md` or `.mdx` file, `frontmatter` has the exact type of what the file says, and `md` is a `string`.

TypeScript asks the mapper about a project once, and again when a code file is saved, so a new call counts from its save.
A project takes part when `.md` and `.mdx` are in the `contentMappers` entry and in `include`; the starters have both.

Folders named through `package.json` or `tsconfig.json` are suggested inside the quotes. They come from the mapper, so no
file is generated. A relative folder is not suggested, because a type cannot know which file it is used in.

## Later, each its own change

- **The post as a component** on each item, and `import Launch from './launch.mdx'` drawn as `<Launch />`, with
  `frontmatter` and `md` as named imports.
- **Images:** `files('./photos/*.jpg')`, where the ending gives the item's type: its address, width and height. `files`
  never changes a file: compressing, resizing and converting belong to a tool the project chooses. First test whether an
  existing Vite image plugin already applies to these files; only if it cannot do something people need, consider a
  function of the project's own that the build runs on each file.
- **The build stops on a post that does not match its type.** Types are gone by then, so this needs the type check to run
  with the build.
- **Data files** (`.yaml`, `.json`).

## Tests

- Each rule above, with alternate-shaped fixtures.
- A built app where the browser filters the list: no post text in any response.
- A built app without `files`: same bytes as before.
- Relative, `package.json` and `tsconfig.json` folders give the same list.
