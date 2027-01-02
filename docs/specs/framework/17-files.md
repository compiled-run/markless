# 17. Files: a Folder of the Project as a Typed List

Status: in progress, 2027-01-01. The owner approved the shape and the name. Each part below says whether it is in the
first version.

```ts
// posts.ts
import { files } from '@markless/core';

export type Post = { title: string; date: string; draft?: boolean };
export const posts = files<Post>('./posts');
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
- **Where it may be called.** At the top level of a `.ts` or `.tsui` module. Elsewhere it fails the build at the call.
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
2. **Only the frontmatter fields the browser's code can read are sent.** A field is left out only when the analysis shows
   nothing in the browser reads it; when the list goes somewhere the analysis cannot follow, every field is sent. First
   version if the existing facts can answer it; otherwise the next one, with the missing fact named here.

## Checking posts against the type

The TypeScript content mapper reads `.md` and `.mdx` files. For a file in a folder some `files<T>()` call names:

- a missing field, a wrong value or an unknown field is an error in that file, on the line of the field (on the opening
  `---` when a field is missing);
- the folder and `T` come from the call itself. There is no setting to write;
- `T` may be declared and exported in the calling file, or imported there. A `T` that cannot be reached from another file
  is an error that says to export it.

For every other `.md` or `.mdx` file, `frontmatter` has the exact type of what the file says.

Folders named through `package.json` or `tsconfig.json` are suggested inside the quotes. They come from a generated types
file, like page addresses. A relative folder is not suggested, because a type cannot know which file it is used in.

## A post drawn in a page

The same for `.md` and `.mdx`.

```tsui
import Launch from '../writing/launch.mdx';

export default function Page() @{
	<main><h1>{Launch.title}</h1><Launch /></main>
}
```

- **One import.** As a tag, `Launch` draws the post. Everywhere else it is the post's details, the values at the top of the
  file (`{}` when there are none). The file can be anywhere in the project, and can also be a page.
- **The build tells the two apart,** from the analyzer's record of each use of the name. Code never holds a function, so a
  detail called `name` or `length` gives the author's value. It also means that `post={Launch}` passes the details, and
  that a script has no component to call.
- **Through a script.** `export { default as Launch } from './launch.mdx'` in a `.ts` file passes on both uses. From a `.tsui` file
  only the tag can be passed on, as with any value such a file re-exports.
- **For tools,** `{ frontmatter, md }` are named imports: the same details, and the text below them as written.
- **How it is made.** The build turns the file into the source of a `.tsui` component beside it, and the compiler takes it
  from there, so state, `@if`, `@for` and resuming need nothing of their own. The details and `md` are modules apart.
- **Styles, ids and headings** are the ones of the file's own page. A `<style>` in the file counts for the whole page.
- **What reaches the browser.** A page is sent the post, its details or `md` only when its own browser code uses it. A
  handler that reads `Launch.title` is sent that title alone, and a page that only draws the post is sent no details.
- **Props and children** on the component stop the build (`MARKLESS_MARKDOWN_TAKES_NO_PROPS`): the file has no place to
  show them.
- **`?raw`, `?url`** and other queries mean what Vite says. A `.md` file that another plugin of the project turns into
  a module stays that plugin's: the build runs the project's plugins on the file to find out. An `.mdx` file is always the
  router's in an app that has one.
- **The details do not change a page.** A Markdown page accepts them at the top and ignores them.

## Later, each its own change

- **The post as a component** on each item of `files()`.
- **Images:** `files('./photos/*.jpg')`, where the ending gives the item's type. By default nothing that changes how a file
  looks. Anything lossy is asked for: `files('./photos/*.jpg', { quality: 80 })`.
- **The build stops on a post that does not match its type.** Types are gone by then, so this needs the type check to run
  with the build.
- **Data files** (`.yaml`, `.json`).

## Tests

- Each rule above, with alternate-shaped fixtures.
- A built app where the browser filters the list: no post text in any response.
- A built app without `files`: same bytes as before.
- Relative, `package.json` and `tsconfig.json` folders give the same list.
