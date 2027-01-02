# 17. Files: a Folder of the Project as a Typed List

Status: in progress, 2027-01-01. The owner approved the shape and the name. Each part below says whether it is in the
first version.

```tsui
import { files } from '@markless/core';

export type Show = { city: string; date: string };
export default function Tour() @{
	const shows = files<Show>('./shows');
	<ul>@for (const show of shows; key show.fileName) { <li>{show.city}</li> }</ul>
}
```

`files` lists files that ship with the app. The build finds and reads them, so the same code works on a host with no
project folder, such as Cloudflare Workers or a phone. It never reads or writes while the app runs: uploads and saving
belong to file storage or a database, and a list from an API is an ordinary function call.

## Contract (first version)

- **What it returns.** An array, one item for each `.md` and `.mdx` file directly in the folder, sorted by `fileName`.
  Every detail at the top of the file is a property of the item (`show.city`), and `fileName` is the name of the file
  without its ending. An item is the author's type plus `fileName: string`, and holds nothing else of ours. Filtering and sorting are `.filter()` and `.sort()`. There is no address on an item: a folder is not a page.
- **`fileName` is the one reserved name.** A file whose details include it fails the build, at that line. Every other name
  is the author's, `name`, `length` and `id` included.
- **Two files with one name** (`a.md` and `a.mdx`) fail the build, naming both.
- **The folder** is one string literal: relative to the calling file (`./posts`), a `package.json` `imports` name
  (`#content/posts`), or a `tsconfig.json` `paths` name. Anything else, and a folder that does not exist, fails the build
  at the call. An empty folder is an empty array.
- **Where it may be called.** Inside a component, like `state()`, or at the top level of a `.ts` or `.tsui` file, to share
  one list between files. The list is fixed at build time either way: a call inside a component makes nothing per render
  and is not state. Anywhere else (a handler, a `computed`, a loop, a block, another function, a `.js` file) the build
  refuses the call and says where to write it. The type stays at module level.
- **One item is one object.** `posts.find(...) === post` is true for the same item anywhere on a page: in a row, in state,
  in another component or file. Each folder's list is one module that every caller imports, because generated code copies
  what a file declares, and a copied item is another object. That module is named `markless-files.js` in the
  listed folder, so the name is reserved there: a file of your own with it is not read.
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
2. **Only the details the browser's code can read are sent.** Not in the first version: every field is sent.
   Existing facts answer a part of it each, and no one of them says which fields of an item are read. The compiler knows
   which paths of a *prop* a component reads (`derivePaths`) and whether the browser reads a page prop at all
   (`server-only-props`); the bundler knows which fixed paths of an imported constant generated code reads
   (`constant-slices`, which stops at `shows.filter(...)`).

   **The missing fact:** for each list a `files()` call makes, the set of item paths that browser code reads, or "all". It
   follows an item from the list into the parameter of an array method's callback, the variable of a `@for`, a
   destructuring, a conditional that picks between two lists, and a component's prop, across every file that imports the
   list, and answers "all" when an item goes anywhere else. It has to be settled for the whole app before the module with
   the list and the page's saved data are written. It belongs in the analyzer, next to the prop paths.

Measured with `files()` inside the component, same page and posts: 52 KB, and no post text in any response. That includes
one field nothing on the page reads; the list is in the page's saved data and in the file the button loads.

That was with the details under `frontmatter`. With the details on the item, both measured on a new set of 300 posts whose
random words compress less: the page with the button went from 88.1 to 86.2 KB, the plain list stayed at 8.3 KB.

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

## A post drawn from a folder

```tsui
const posts = files<Details>('./posts');
@for (const Post of posts; key Post.fileName) {
	<li><h2>{Post.title}</h2><Post /></li>
}
```

```tsui
const Post = posts.find((each) => each.fileName === params.name);
if (!Post) http.response.status = 404;
@if (Post) { <Post /> } @else { <p>No such post</p> }
```

- **An item is still plain data.** `<Post />` is the only thing that is special. The build writes a `@switch` on
  `Post.fileName` in its place, with one `@case` for each file of the folder, each drawing that file as an imported post.
  Nothing is looked up in a table while the app runs, and only the page that draws the posts imports them.
- **The fact it stands on** is which `files()` list a value comes from. `itemTags` in the compiler follows it through the
  analyzer's bindings and references: `@for`, `find`, `findLast`, `at`, `posts[0]`, `[...posts]`, `filter`, `slice`,
  `sort`, `reverse`, `??`, a choice between two values, `state()`, `computed()`, and the exports of other files.
- **When the build cannot tell the list,** the tag stops it with the error for a component picked at run time. That is an
  item from a prop, from a function of your own, or from two folders.
- **`<post />` in lower case** stops the build (`MARKLESS_FILES_TAG_LOWERCASE`) and says to write `<Post />`. The name is
  looked up in the scope of the tag: an HTML element names no variable, a post does. A tag with attributes or children stays
  the element, so `<article class="wide">…</article>` beside an item called `article` is fine.
- **When no post matches,** `find` gives `undefined`, as on any array. `<Post />` then draws nothing. The type check asks
  for the `@if`, and the page says itself that the post is missing.
- **Props and children** stop the build, as on an imported post.
- **Types.** `FileItem` can stand as a tag. A detail called `name` or `length` has the author's type; without one, both are
  `undefined` and not the ones of a function.
- **What reaches the browser.**

  Measured on a built app with 40 posts of 600 words, 10 of them with a button that holds state:

  | Page | Posts sent | Transferred |
  |---|---|---|
  | Titles only, with a button that shortens the list | 0 | 49 KB |
  | One post, chosen by the address | 1 | 59 KB |
  | Every post | 40 | 157 KB |
  | One post, chosen by a button in the browser | 40 | 187 KB |

  When the browser itself chooses, all posts are sent, as with any `@switch` on browser state. Loading a case when it is
  chosen is a separate change to `@switch`. Until then a post is best chosen by its address.

## Later, each its own change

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
- An item compared with `===` in a row, after a state change, in dev and in a built app.
